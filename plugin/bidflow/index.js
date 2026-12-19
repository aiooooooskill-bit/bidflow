import { createProjectFiles } from './host/files.js';
import { createLibrary } from './host/library.js';
import { createKnowledge } from './host/knowledge.js';
import { currentRoute, modelContext } from './host/model.js';
import { createNotices } from './host/notices.js';
import { createEngine, failure, readConfig } from './host/projects.js';
import { recognizeCreation } from './host/recognition.js';
import { createScheduler } from './host/scheduler.js';
import { createWorkflow, factsForPage } from './host/workflow.js';

export const name = 'bidflow';
export const inject = ['connection', 'llm', 'agentDefaultModel', 'attachments'];
export const RPC_PATH = '/api/bidflow/rpc';
export const UPLOAD_PATH = '/api/bidflow/upload';
export const DOWNLOAD_PATH = '/api/bidflow/download';

function errorResponse(error, status = 200) {
  if (error.code === 'ENAMETOOLONG') {
    error = failure('path-too-long', '文件路径过长，请缩短项目名或文件名。');
  } else if (['EBUSY', 'EPERM'].includes(error.code) && error.syscall === 'rename') {
    error = failure('file-busy', '无法替换文件，请先在 Word 中关闭该文件再重试。');
  }
  const code = error.code?.startsWith?.('bidflow/') ? error.code : 'bidflow/request-failed';
  const message = code === 'bidflow/request-failed' ? '请求失败，请检查项目目录及文件。' : error.message;
  return Response.json({ ok: false, error: { code, message } }, { status });
}

export function apply(ctx, raw) {
  const config = readConfig(raw);
  const models = modelContext(ctx, config.concurrency);
  const engine = createEngine(config, (prompt, check, signal) => recognizeCreation(models, config, prompt, check, signal));
  let kit;
  ctx.inject?.(['officeKit'], scope => {
    kit = scope.officeKit;
    scope.effect(() => () => { kit = undefined; });
  });
  const files = createProjectFiles(engine, () => kit);
  const lifetime = new AbortController();
  let notify;
  ctx.inject?.(['sessionController'], scope => {
    const binding = new AbortController();
    notify = createNotices(scope, engine, files, AbortSignal.any([lifetime.signal, binding.signal]));
    scope.effect(() => () => { binding.abort(); notify = undefined; });
  });
  const scheduler = createScheduler(models, config, engine, event => notify?.(event));
  const workflow = createWorkflow(engine, scheduler);
  const library = createLibrary(models, config, engine, files, lifetime.signal);
  const knowledge = createKnowledge(engine, lifetime.signal);

  async function status(project, signal) {
    const signals = signal ? [signal, lifetime.signal] : [lifetime.signal];
    const [info, source, details, sources, outputs] = await Promise.all([
      engine.status(project, AbortSignal.any(signals)), engine.sourceInfo(project),
      engine.details(project, AbortSignal.any(signals)), files.sources(project), files.views(project),
    ]);
    const run = scheduler.run(project);
    if (info.done && run.state === 'idle') run.state = 'done';
    const fields = factsForPage(info.facts);
    if (sources.components) fields.sourceCount = sources.source.length;
    return { ...info, ...source, ...details, ...sources, ...outputs, fields, run,
      sourceFile: sources.source[0] ?? source.sourceFile };
  }

  const service = {
    skillsDir: engine.skillsDir,
    async listProjects(signal) {
      const { projects: rows } = await engine.list(signal);
      const projects = rows.map(({ name, status: info, creation_deadline, holes, error }) => {
        if (error) return { name, error, activeSteps: [], completed: 0, total: 0, runState: 'error' };
        const fields = factsForPage(info.facts);
        if (!fields.deadline && !info.steps.some(s => s.name === 'facts' && s.status === 'done')) {
          fields.deadline = creation_deadline;
        }
        const activeSteps = info.steps.filter(step => step.status === 'active')
          .map(({ name, title }) => ({ name, title }));
        const completed = info.steps.filter(step => step.status === 'done').length;
        const { state } = scheduler.run(name);
        return {
          name, activeSteps, completed, total: info.steps.length, version: info.version,
          steps: info.steps, gate: info.gate, gates: info.gates, done: info.done, review: info.review,
          meta: info.meta, fields, ...(holes && { holes }),
          draft: info.steps.some(s => s.name === 'write' && s.status === 'done'),
          runState: info.done && state === 'idle' ? 'done' : state,
        };
      });
      return { dataRoot: engine.dataRoot, projects };
    },
    status,
    async runs(signal) {
      return (await engine.listProjects(signal)).map(scheduler.run);
    },
    ...workflow,
    pause: workflow.stop,
    resume: workflow.start,
    bidders: engine.bidders,
    async statistics(signal) {
      const [{ projects }, growth] = await Promise.all([
        service.listProjects(signal), engine.growthPage('counts', {}, signal),
      ]);
      return { projects, growth };
    },
    exportDraft: engine.exportDraft,
    firstWord: files.firstWord,
    locateWord: files.locateWord,
    source: engine.source,
    interpret: engine.interpret,
    searchUnits: engine.searchUnits,
    outline: engine.outline,
    bidder: engine.bidder,
    picks: engine.picks,
    review: (project, signal) => engine.written('review', project, undefined, signal),
    assemble: (project, signal) => engine.written('assemble', project, undefined, signal),
    fill: (project, signal) => engine.written('fill', project, undefined, signal),
    proposeFill: (project, values) => workflow.editWritten(project, 'propose-fill', { values }),
    editOrganization: engine.editOrganization,
    libraryPath: files.libraryPath,
    viewPath: files.viewPath,
    async tasks(project, step, signal) {
      const value = await engine.tasks(project, step, signal);
      for (const group of value.steps) {
        for (const task of group.tasks) {
          task.leased_at = task.leased_at == null ? null : Math.round(task.leased_at * 1000);
          task.done_at = task.done_at == null ? null : Math.round(task.done_at * 1000);
        }
      }
      return value;
    },
    partial: engine.partial,
    views: files.views,
    view: files.view,
    async growth(project, signal) {
      const [counts, wiki] = await Promise.all([engine.growth(project, signal), engine.knowledge('counts', {}, signal)]);
      return { ...counts, pending: wiki.pending };
    },
    async create(project) {
      await engine.checkCreate(project);
      return { project };
    },
    session: files.session,
    config: () => {
      const { provider, model, effort } = currentRoute(ctx, config);
      return { provider: provider ?? null, model: model ?? null, effort: effort ?? null, concurrency: config.concurrency };
    },
  };

  ctx.effect(() => ctx.reflect.provide('bidflowProjects', service));
  ctx.effect(() => () => {
    lifetime.abort();
    return Promise.all([scheduler.dispose(), files.dispose(), library.dispose(), knowledge.dispose()]);
  });
  ctx.effect(() => ctx.connection.fetch.register({
    path: RPC_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch(request) {
      let body;
      try {
        body = await request.json();
      } catch {
        return Response.json({
          ok: false, error: { code: 'bidflow/bad-request', message: '请求体必须是 JSON。' },
        }, { status: 400 });
      }
      try {
        const { method, payload } = body ?? {};
        const project = payload?.project ?? payload?.name;
        let value;
        switch (method) {
          case 'listProjects': value = await service.listProjects(request.signal); break;
          case 'statistics': value = await service.statistics(request.signal); break;
          case 'lots':
          case 'confirmLots':
            value = await files.batch(payload ?? {}, AbortSignal.any([request.signal, lifetime.signal]), method === 'lots');
            break;
          case 'bidders': value = await service.bidders(request.signal); break;
          case 'status': value = await service.status(project, request.signal); break;
          case 'runs': value = await service.runs(request.signal); break;
          case 'start': value = await service.start(project, payload?.until); break;
          case 'stop': value = await service.stop(project); break;
          case 'pause': value = await service.pause(project); break;
          case 'resume': value = await service.resume(project); break;
          case 'gate': value = await service.gate(project, payload?.number, payload); break;
          case 'rerun': value = await service.rerun(project, payload?.step, payload?.reselect); break;
          case 'archive': value = await service.archive(project, payload?.stopRun); break;
          case 'restore': value = await service.restore(project); break;
          case 'result': value = await service.result(project, payload?.result); break;
          case 'exportDraft': value = await service.exportDraft(project); break;
          case 'firstWord': value = await service.firstWord(project); break;
          case 'locateWord': value = await service.locateWord(project, payload?.unit, request.signal); break;
          case 'source': value = await service.source(project, request.signal); break;
          case 'interpret': value = await service.interpret(project, request.signal); break;
          case 'searchUnits': value = await service.searchUnits(project, payload.query, request.signal); break;
          case 'fill': value = await service.fill(project, request.signal); break;
          case 'document': value = await engine.written(method, project, { chapter: payload?.chapter, withSource: true }, request.signal); break;
          case 'review':
          case 'assemble': value = await service[method](project, request.signal); break;
          case 'volumes': value = await engine.written(method, project, undefined, request.signal); break;
          case 'reviewAction': value = await service.editWritten(project, 'review-action', payload); break;
          case 'finalCheck': value = await service.editWritten(project, 'final-check', payload); break;
          case 'saveVolumes': value = await service.editWritten(project, 'save-volumes', payload); break;
          case 'exportDelivery':
            if (!['review', 'checklist', 'labels', 'draft', 'final'].includes(payload?.kind)) {
              throw failure('bad-request', '导出类型无效。');
            }
            value = await service.editWritten(project, 'export-delivery', payload);
            break;
          case 'saveFill': value = await service.editWritten(project, 'save-fill', payload); break;
          case 'editDocument': value = await service.editWritten(project, 'edit-document', payload); break;
          case 'checkAction': value = await service.editWritten(project, 'check-action', payload); break;
          case 'startCheck': value = await service.runWritten(project, 'start-check', payload); break;
          case 'chapterRewrite': value = await service.runWritten(project, 'chapter-rewrite', payload); break;
          case 'undoChapterRewrite': value = await service.editWritten(project, 'undo-chapter-rewrite', payload); break;
          case 'previewChapter': {
            const { file, ...location } = await engine.written('locate-chapter', project, payload);
            const path = await files.viewPath(project, file, 'docx');
            value = { path, ...location };
            break;
          }
          case 'outline': value = await service.outline(project, request.signal); break;
          case 'bidder': value = await service.bidder(project, request.signal); break;
          case 'pick': value = await service.picks(project, request.signal); break;
          case 'chooseBidder': value = await service.editOrganization(project, 'choose-bidder', payload); break;
          case 'saveBidderField': value = await service.editOrganization(project, 'save-bidder-field', payload); break;
          case 'setPick': value = await service.editOrganization(project, 'set-pick', payload); break;
          case 'libraryPath': value = await service.libraryPath(project, payload, request.signal); break;
          case 'library': value = await library.action(payload?.operation, payload?.form, request.signal); break;
          case 'libraryPreview': value = await library.preview(payload, request.signal); break;
          case 'librarySession': value = await files.librarySession(payload ?? {}); break;
          case 'wiki': {
            const { operation, form = {} } = payload ?? {};
            if (!['snapshot', 'submit', 'accept', 'reject'].includes(operation)) {
              throw failure('bad-wiki', '未知的知识库操作。');
            }
            value = await engine.knowledge(operation, form, operation === 'snapshot' ? request.signal : undefined);
            break;
          }
          case 'evaluationStatus': value = knowledge.status(); break;
          case 'evaluationStart': value = knowledge.start(payload?.id); break;
          case 'growthPage': {
            const { operation, form = {} } = payload ?? {};
            if (!['snapshot', 'rows', 'saveDatasets'].includes(operation)) {
              throw failure('bad-growth', '未知的一同成长操作。');
            }
            value = await engine.growthPage(operation, form, operation === 'saveDatasets' ? undefined : request.signal);
            break;
          }
          case 'growthPreview': value = await knowledge.preview(payload ?? {}, request.signal); break;
          case 'growthExport': value = await knowledge.exportDataset(AbortSignal.any([lifetime.signal, request.signal])); break;
          case 'renameOutlineChapter': value = await service.editOutline(project, 'rename-outline-chapter', payload); break;
          case 'addOutlineChapter': value = await service.editOutline(project, 'add-outline-chapter', payload); break;
          case 'deleteOutlineChapter': value = await service.editOutline(project, 'delete-outline-chapter', payload); break;
          case 'orderOutlineChapters': value = await service.editOutline(project, 'order-outline-chapters', payload); break;
          case 'moveOutlineEntries': value = await service.editOutline(project, 'move-outline-entries', payload); break;
          case 'reviewUnassigned': value = await service.editOutline(project, 'review-unassigned', payload); break;
          case 'adjustOutline': value = await service.adjustOutline(project, payload); break;
          case 'undoOutline': value = await service.editOutline(project, 'undo-outline', payload); break;
          case 'viewPath': value = await service.viewPath(project, payload?.file, payload?.folder); break;
          case 'checkInterpret': value = await service.reviewInterpret(project, 'check-interpret', payload); break;
          case 'correctLabel': value = await service.reviewInterpret(project, 'correct-label', payload); break;
          case 'editFacts': value = await service.reviewInterpret(project, 'edit-facts', payload); break;
          case 'undoManual': value = await service.reviewInterpret(project, 'undo-manual', payload); break;
          case 'assignSource': value = await service.reviewInterpret(project, 'assign-source', payload); break;
          case 'redoInterpret': value = await service.redoInterpret(project, payload); break;
          case 'config': value = service.config(); break;
          case 'tasks': value = await service.tasks(project, payload?.step, request.signal); break;
          case 'partial': value = await service.partial(project, request.signal); break;
          case 'views': value = await service.views(project); break;
          case 'view': value = await service.view(project, payload?.file); break;
          case 'growth': value = await service.growth(project, request.signal); break;
          case 'create': value = await service.create(project); break;
          case 'requeue': value = await service.requeue(project, payload?.step); break;
          case 'session': value = await service.session(project, payload); break;
          default: throw failure('unknown-method', '未知的 bidflow 接口。');
        }
        return Response.json({ ok: true, value });
      } catch (error) {
        return errorResponse(error);
      }
    },
  }), 'bidflow: rpc');
  ctx.effect(() => ctx.connection.fetch.register({
    path: UPLOAD_PATH,
    methods: ['POST'],
    requestBody: 'streaming',
    async fetch(request) {
      try {
        const signal = AbortSignal.any([lifetime.signal, request.signal]);
        const value = request.headers.get('x-bidflow-upload-mode') === 'library'
          ? await library.upload(request, signal) : await files.upload(request, signal);
        return Response.json({ ok: true, value },
          { status: request.headers.get('x-bidflow-upload-mode') === 'inspect' ? 200 : 201 });
      } catch (error) {
        const status = { 'bidflow/project-exists': 409, 'bidflow/upload-too-large': 413,
          'bidflow/engine-failed': 502 }[error.code] ?? 400;
        return errorResponse(error, status);
      }
    },
  }), 'bidflow: upload');
  ctx.effect(() => ctx.connection.fetch.register({
    path: DOWNLOAD_PATH,
    methods: ['GET'],
    requestBody: 'buffered',
    async fetch(request) {
      try {
        const params = new URL(request.url).searchParams;
        if (params.get('library') === 'download') return await library.download(Object.fromEntries(params), request.signal);
        if (params.get('library') === 'thumbnail') {
          return await library.thumbnail(Object.fromEntries(params), request.signal);
        }
        if (params.has('dataset')) return await knowledge.download(params.get('dataset'));
        return await files.download(params.get('project'), params.get('file'), params.get('edition'));
      } catch (error) {
        const status = ['bidflow/file-not-found', 'bidflow/project-not-found'].includes(error.code) ? 404 : 400;
        return errorResponse(error, status);
      }
    },
  }), 'bidflow: download');
}
