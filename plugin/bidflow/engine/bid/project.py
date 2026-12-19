"""项目目录、读写和事件日志。"""
from __future__ import annotations

import json
import os
import time
from pathlib import Path

PACKAGE_ROOT = Path(__file__).resolve().parents[2]
DATA_ROOT = Path.home() / 'bidflow'
PROJECTS = Path(os.environ.get('BIDFLOW_PROJECTS') or DATA_ROOT / 'projects').resolve()
SKILLS = PACKAGE_ROOT / 'skills'
REQUIRED_GATES = {4, 6}
WINDOWS_DEVICES = {'CON', 'PRN', 'AUX', 'NUL', 'CONIN$', 'CONOUT$'} | {
    port + n for port in ('COM', 'LPT') for n in '123456789¹²³'
}


def checked_path(path: Path) -> Path:
    if os.name == 'nt' and len(str(path).encode('utf-16-le')) > 260 * 2:
        raise ValueError('完整文件路径超过 260 个字符，请缩短项目名或文件名。')
    return path


def project_dir(name: str) -> Path:
    if (not isinstance(name, str) or not name.strip() or name in ('.', '..')
            or any(c in '/\\' or ord(c) < 32 or ord(c) == 127 for c in name)):
        raise ValueError('项目名必须是单个有效的目录名。')
    if os.name == 'nt' and (name.endswith((' ', '.')) or any(c in '<>:"|?*' for c in name)
                            or name.split('.')[0].rstrip().upper() in WINDOWS_DEVICES):
        raise ValueError('请使用有效的 Windows 项目名，避开保留名称、特殊字符和末尾的空格或点。')
    return checked_path(PROJECTS / name)


class Project:
    def __init__(self, name: str):
        self.name = name
        self.dir = project_dir(name)
        if self.dir.is_symlink() or not self.dir.is_dir():
            raise SystemExit(f'项目不存在：{name}（先运行 bid init）')

    def p(self, *parts) -> Path:
        return checked_path(self.dir.joinpath(*parts))

    def read_json(self, *parts, default=None):
        f = self.p(*parts)
        return json.loads(f.read_text('utf-8')) if f.is_file() else default

    def write_json(self, value, *parts):
        f = self.p(*parts)
        f.parent.mkdir(parents=True, exist_ok=True)
        tmp = f.with_suffix(f.suffix + '.tmp')
        tmp.write_text(json.dumps(value, ensure_ascii=False, indent=1), 'utf-8')
        os.replace(tmp, f)

    def write_text(self, text, *parts):
        f = self.p(*parts)
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(text, 'utf-8')
        return f

    def units(self) -> list[dict]:
        return [json.loads(l) for l in self.p('parse', 'units.jsonl').read_text('utf-8').splitlines() if l]

    def unit_map(self) -> dict:
        return {u['id']: u for u in self.units()}

    def chapters(self) -> list[dict]:
        return self.read_json('parse', 'chapters.json')

    def meta(self):
        info = self.dir.stat()
        saved = self.read_json('meta.json', default={})
        return {
            'short_name': self.name, 'created_at': getattr(info, 'st_birthtime', info.st_mtime),
            'bidder': None, 'gates': list(range(1, 7)), 'run_intent': 'running',
            'archived': False, 'archived_at': None, 'result': None, **saved,
        }

    def log(self, event: str, **data):
        f = self.p('events.jsonl')
        with f.open('a', encoding='utf-8') as fh:
            fh.write(json.dumps({'t': round(time.time(), 1), 'event': event, **data}, ensure_ascii=False) + '\n')

    def events(self) -> list[dict]:
        f = self.p('events.jsonl')
        if not f.is_file():
            return []
        return [json.loads(l) for l in f.read_text('utf-8').splitlines() if l]


def skill_rules(name: str) -> str:
    """技能正文（去掉 frontmatter）。方法论只写在技能里，任务文件引用同一份。"""
    text = (SKILLS / name / 'SKILL.md').read_text('utf-8')
    if text.startswith('---'):
        text = text.split('---', 2)[2]
    return text.strip()


def unit_line(u: dict, with_lead: bool = True, role: str | None = None) -> str:
    extra = ''
    if u.get('header'):
        extra = f'（表头：{u["header"][:80]}）'
    elif with_lead and u.get('lead'):
        extra = f'（承接：{u["lead"][:60]}）'
    tag = f'[标题{u["level"] + 1}] ' if u.get('level') is not None else ''
    mark = f'[{role}] ' if role in ('合同模板', '格式模板') else ''
    return f'{u["id"]} {mark}{tag}{u["text"]}{extra}'
