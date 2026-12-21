"""发版前从仓库根目录运行 uv run --project plugin/bidflow/engine --frozen python market/build-wiki-history.py。"""
import io
import json
import subprocess
import tarfile
from pathlib import Path

from bid import wiki, wiki_review

ROOT = Path(__file__).resolve().parents[1]
DEFAULTS = ROOT / 'plugin/bidflow/defaults'
PAGES = DEFAULTS / 'wiki'


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def fingerprint(rel, text):
    _, _, content = wiki.split_page(text.replace('\r\n', '\n'))
    body, _ = wiki.split_changes(content)
    return rel.with_suffix('').as_posix(), wiki_review.digest(body)


def tagged_pages(tag):
    data = git('archive', '--format=tar', f'{tag}:{PAGES.relative_to(ROOT)}')
    with tarfile.open(fileobj=io.BytesIO(data)) as archive:
        for item in archive:
            rel = Path(item.name)
            if item.isfile() and rel.suffix == '.md' and rel.parent.name in wiki.CATEGORIES:
                yield fingerprint(rel, archive.extractfile(item).read().decode('utf-8'))


def main():
    tags = git('tag', '--list', 'v*', '--sort=creatordate').decode().splitlines()
    history = {}
    for tag in tags:
        for key, digest in tagged_pages(tag):
            history.setdefault(key, {})[digest] = tag[1:]
    current = dict(fingerprint(path.relative_to(PAGES), path.read_text('utf-8'))
                   for category in wiki.CATEGORIES for path in (PAGES / category).glob('*.md'))
    for key, digest in current.items():
        history.setdefault(key, {})[digest] = None
    # 主清单仅含正文摘要。另记旧正文最后出现的标签，供没有本地版本记录的用户查看更新日志。
    versions = {key: {digest: tag for digest, tag in rows.items() if tag}
                for key, rows in history.items() if any(rows.values())}
    for name, data in [('wiki-history', {key: list(rows) for key, rows in history.items()}),
                       ('wiki-versions', versions)]:
        (DEFAULTS / f'{name}.json').write_text(
            json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + '\n', encoding='utf-8')
    print(f'{len(tags)} 个标签 + 工作区，{len(history)} 页，{sum(map(len, history.values()))} 份正文摘要')


if __name__ == '__main__':
    main()
