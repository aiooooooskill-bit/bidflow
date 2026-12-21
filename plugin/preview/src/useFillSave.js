import { useLayoutEffect, useRef, useState } from 'react';

const empty = { values: {}, expected: {}, undo: [], tableEdits: {}, financeOff: {}, originalEdits: {}, roleEdits: {} };
const hasKeys = object => Object.keys(object).length > 0;
const dirty = edits => edits.undo.length > 0 || hasKeys(edits.values) || hasKeys(edits.tableEdits)
  || hasKeys(edits.financeOff) || hasKeys(edits.originalEdits) || hasKeys(edits.roleEdits);
const conflict = /已(?:经)?(?:修改|变化|更改)[，,]\s*请刷新|\bexpected\b.*(?:不符|不匹配|mismatch)/iu;

// 每次编辑都替换对应条目。仅移除快照中未被再次编辑的条目，保留其他字段的原始预期值。
function remaining(current, sent) {
  const changed = (now, before) => Object.fromEntries(Object.entries(now).filter(([key, value]) => value !== before[key]));
  const values = changed(current.values, sent.values);
  const expected = Object.fromEntries(Object.keys(values).map(key =>
    [key, Object.hasOwn(sent.values, key) ? sent.values[key].trim() : current.expected[key]]));
  const tableEdits = changed(current.tableEdits, sent.tableEdits);
  for (const [id, edit] of Object.entries(tableEdits)) {
    const old = sent.tableEdits[id];
    if (old) tableEdits[id] = { ...edit, expected: {
      value: old.value?.trim() ?? old.expected.value, blank: old.blank ?? old.expected.blank,
    } };
  }
  const originalEdits = changed(current.originalEdits, sent.originalEdits);
  for (const [id, edit] of Object.entries(originalEdits)) {
    const old = sent.originalEdits[id];
    if (old) originalEdits[id] = { ...edit, expected: old.restore ? null : old.selected };
  }
  return { values, expected, tableEdits, originalEdits, roleEdits: changed(current.roleEdits, sent.roleEdits),
    financeOff: changed(current.financeOff, sent.financeOff),
    undo: current.undo.filter(key => !sent.undo.includes(key)) };
}

export function useFillSave({ enabled, busy, beforeLeave, saveFill, readFill, payload, afterSave }) {
  const state = useRef({ edits: empty, units: {} }).current;
  const [view, setView] = useState({ edits: empty });

  function publish() {
    setView({ edits: state.edits, saving: state.mode, failure: state.failure, saved: state.saved,
      reread: state.readPending?.mode });
  }

  function edit(change) {
    state.edits = change(state.edits);
    state.saved = '';
    clearTimeout(state.timer);
    if (state.failure !== 'conflict') state.failure = null;
    if (state.enabled && !state.failure && dirty(state.edits)) {
      const timer = setTimeout(() => flush(false, timer), 1500);
      state.timer = timer;
    }
    publish();
  }

  async function persist(mode) {
    const sent = state.edits;
    try {
      await saveFill(state.payload(mode, state.units, sent), !!state.exiting);
    } catch (error) {
      if (conflict.test(error.message)) {
        state.failure = 'conflict';
        clearTimeout(state.timer);
      } else if (state.edits === sent) {
        // 已有新输入时保留它自己的防抖计时。没有新输入才停在失败态。
        state.failure = mode;
      }
      return false;
    }

    // 后端只返回 saved。写成功后只重读，不因读失败而重复提交（尤其是人员入库）。
    state.readPending = { mode, sent };
    return readSaved(sent);
  }

  async function readSaved(attempt) {
    const { mode, sent } = state.readPending;
    let data;
    try {
      data = await readFill();
    } catch {
      if (state.edits === attempt) state.failure = 'read';
      return false;
    }
    state.readPending = null;
    state.edits = remaining(state.edits, sent);
    if (mode === 'auto') {
      for (const row of data.fields) {
        if (!row.can_store || !Object.hasOwn(sent.values, row.field)) continue;
        const value = sent.values[row.field].trim();
        if (value) state.units[row.field] = value;
        else delete state.units[row.field];
      }
      state.saved = '已自动保存 ' + new Date().toTimeString().slice(0, 5);
    } else {
      state.units = {};
      state.saved = '已保存';
      afterSave(mode);
    }
    return true;
  }

  function save(mode) {
    if (state.running || state.busy || state.failure === 'conflict' || (mode === 'auto' && !state.enabled)) return false;
    const timer = state.timer;
    clearTimeout(timer);
    const reread = state.readPending?.mode;
    state.failure = null;
    state.mode = reread || mode;
    publish();
    state.running = (reread ? readSaved(state.edits) : persist(mode)).finally(() => {
      state.running = null;
      state.mode = null;
      publish();
    });
    // 重读旧快照时，新输入已经等过防抖。只补交剩下的修改。
    if (reread === 'auto') return state.running.then(ok => ok && flush(false, timer));
    return state.running;
  }

  async function flush(leaving = false, timer) {
    if (state.running) {
      await state.running;
      return flush(leaving, timer);
    }
    if (!state.enabled || (timer && timer !== state.timer)) return true;
    if (state.failure) return false;
    if (state.busy) {
      state.waiting ??= Promise.withResolvers();
      await state.waiting.promise;
      return flush(leaving, timer);
    }
    if (!dirty(state.edits)) return true;
    const saved = await save('auto');
    return leaving ? flush(true) : saved;
  }

  useLayoutEffect(() => {
    Object.assign(state, { enabled, busy, payload });
    if (!enabled) clearTimeout(state.timer);
    if (!busy || !enabled) {
      state.waiting?.resolve();
      state.waiting = null;
    }
  });
  useLayoutEffect(() => {
    const leave = () => flush(true);
    const exit = () => {
      state.exiting = true;
      void leave();
    };
    const visibility = () => {
      state.exiting = document.hidden;
      if (document.hidden) void leave();
    };
    state.exiting = false;
    beforeLeave.current = leave;
    window.addEventListener('pagehide', exit);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      beforeLeave.current = null;
      window.removeEventListener('pagehide', exit);
      document.removeEventListener('visibilitychange', visibility);
      clearTimeout(state.timer);
      exit();
    };
  }, [beforeLeave]);

  return { ...view, dirty: dirty(view.edits), edit, flush, save };
}
