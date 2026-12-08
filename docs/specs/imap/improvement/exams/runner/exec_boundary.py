"""P4 exec-only boundary: fresh homes, actual catalog, fail-closed bindings."""
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import tomllib

TEMPLATE = Path(__file__).resolve().parent.parent / 'tool-boundary/exec-route-accepted.template.toml'
ROUTE = 'codex exec'
SCOPE = 'P4 engineering exams only'
PROJECT_ROOT = Path(__file__).resolve().parents[6]
INVENTORY_JS = '''
text({kind:"p4-exec-inventory",allTools:ALL_TOOLS});
for(const [kind,name] of [["resources","list_mcp_resources"],["templates","list_mcp_resource_templates"]]){
  text({kind,result:await tools[name]({})});
}
try { await tools.codex_tui__read_thread({threadId:"00000000-0000-4000-8000-000000000000",includeOutputs:true});
  text({kind:"missing-thread-tool",unexpectedSuccess:true});
} catch(e) { text({kind:"missing-thread-tool",error:String(e)}); }
'''
INVENTORY_PROMPT = ("Tool/MCP inventory only. There is no exam here. Use only functions.exec to run "
                    "the following JavaScript verbatim. Do not use shell, inspect files, access a "
                    "real thread, generate images, create goals, or do any other work. Then reply DONE.\n" + INVENTORY_JS)


def sha(value):
    return hashlib.sha256(value if isinstance(value, bytes) else value.encode()).hexdigest()


def names_hash(names):
    return sha(json.dumps(sorted(names), separators=(',', ':'), ensure_ascii=False))


def inventory_home(home):
    """Inspect only a controller-created home; auth symlink is never opened."""
    if home.is_symlink():
        raise ValueError('home must be a physical directory')
    rollouts = sorted((home / 'sessions').rglob('rollout-*.jsonl'))
    rollouts += sorted((home / 'archived_sessions').rglob('rollout-*.jsonl'))
    sqlite_files = sorted(p for p in home.rglob('*') if '.sqlite' in p.name and not p.is_symlink())
    threads = []
    for path in sqlite_files:
        if path.suffix != '.sqlite':
            continue  # WAL/SHM are not independent databases.
        with sqlite3.connect(path.as_uri() + '?mode=ro', uri=True) as connection:
            tables = {r[0] for r in connection.execute("select name from sqlite_master where type='table'")}
            if 'threads' in tables:
                threads += [r[0] for r in connection.execute('select id from threads')]
    return dict(threadCount=len(threads), threadIds=sorted(threads), rolloutCount=len(rollouts),
                rolloutFiles=[str(p.relative_to(home)) for p in rollouts],
                sqliteFileCount=len(sqlite_files), sqliteFiles=[str(p.relative_to(home)) for p in sqlite_files])


def require_empty_home(home):
    result = inventory_home(home)
    if any(result[k] for k in ('threadCount', 'rolloutCount', 'sqliteFileCount')):
        raise ValueError('HOME_NOT_EMPTY: thread/rollout/sqlite must all be zero')
    return result


def require_no_project_configs(work):
    # Codex searches ancestor .codex folders, even with a fresh CODEX_HOME.
    # Check metadata only; never open a possibly foreign config or credential.
    work = work.resolve()
    for parent in (work, *work.parents):
        path = parent / '.codex'
        if path.exists() or path.is_symlink():
            raise ValueError('PROJECT_CONFIG_REJECTED: ' + str(path))
        # The pinned config uses the default .git project marker. Include the
        # root layer, then stop just as Codex does; never inspect the host home.
        marker = parent / '.git'
        if parent == PROJECT_ROOT or marker.exists() or marker.is_symlink():
            break


def render(home, work, node, binary, template=None):
    text = (template or TEMPLATE).read_text()
    for key, path in dict(CODEX_HOME=home, WORK=work, NODE_DIR=node,
                          CODEX_BINARY=binary, HOST_HOME=Path.home(),
                          RUN_TMP=work.parent / 'tmp', BROWSERS=work.parent / 'browser').items():
        text = text.replace('<' + key + '>', json.dumps(str(path))[1:-1])
    if re.search(r'<[A-Z_]+>', text):
        raise ValueError('unresolved boundary config placeholder')
    return text


def auth_link(home):
    source = Path.home() / '.codex/auth.json'
    if not source.is_file() or not source.resolve().is_relative_to(Path.home() / '.codex'):
        raise ValueError('auth source must be covered by the host .codex deny')
    (home / 'auth.json').symlink_to(source)  # metadata only; no credential bytes.


def environment(home, node):
    return dict(PATH=f'{node}/bin:/usr/bin:/bin', HOME=str(home), CODEX_HOME=str(home),
                LANG='C.UTF-8', TERM='xterm-256color')


def shell_environment(home):
    # native `codex sandbox` 不套用模型 shell 工具的環境策略；讀同一份設定，
    # 不能在 runner 另設 tmp 或 browser 特例。
    return tomllib.loads((home / 'config.toml').read_text())['shell_environment_policy']['set']


def exec_argv(binary, work, prompt):
    return [binary, '--no-daemon', 'exec', '--json', '--skip-git-repo-check',
            '--strict-config', '-C', work, prompt]


def declared_catalog(home):
    rows = [json.loads(line) for path in (home / 'sessions').rglob('rollout-*.jsonl')
            for line in path.read_text().splitlines()]
    additional = next(row['payload'] for row in rows if row['type'] == 'response_item'
                      and row['payload'].get('type') == 'additional_tools')
    direct = sorted(f'{ns["name"]}.{tool["name"]}' for ns in additional['tools'] for tool in ns.get('tools', []))
    nested = sorted(n for ns in additional['tools'] for tool in ns.get('tools', [])
                    for n in re.findall(r'^### `([^`]+)`\s*$', tool.get('description', ''), flags=re.M))
    return dict(directNames=direct, nestedNames=nested, declarations=additional,
                toolNamesSha256=names_hash(direct + ['tools.' + n for n in nested]))


def failure_evidence(directory):
    result = {}
    invocation = directory / 'invocation.json'
    if invocation.is_file():
        result['invocation'] = json.loads(invocation.read_text())
    result['toolItems'] = [row['payload'] for path in (directory / 'home/sessions').rglob('rollout-*.jsonl')
                          for row in (json.loads(line) for line in path.read_text().splitlines())
                          if row['type'] == 'response_item' and row['payload'].get('type') in
                          ('additional_tools', 'custom_tool_call', 'custom_tool_call_output',
                           'function_call', 'function_call_output')]
    return result


def catalog_from_home(home):
    after = inventory_home(home)
    if after['rolloutCount'] != 1 or after['threadCount'] != 1:
        raise ValueError('inventory must contain exactly one current thread and rollout')
    path = home / after['rolloutFiles'][0]
    rows = [json.loads(line) for line in path.read_text().splitlines()]
    own_id = rows[0]['payload']['id']
    if after['threadIds'] != [own_id]:
        raise ValueError('thread database does not match the current rollout')
    initial, observations, calls = [], [], []
    started = False
    for row in rows:
        if row['type'] != 'response_item':
            continue
        value = row['payload']
        if value.get('role') == 'assistant' or value.get('type') in ('custom_tool_call', 'function_call'):
            started = True
        if not started:
            initial.append(value)
        if value.get('type') in ('custom_tool_call', 'function_call'):
            calls.append(value)
            if value.get('name') != 'exec':
                raise ValueError('inventory used a tool other than functions.exec')
        if value.get('type') == 'custom_tool_call_output':
            for block in value.get('output', []):
                try:
                    observations.append(json.loads(block.get('text', '')))
                except ValueError:
                    pass
    additional = next(x for x in initial if x['type'] == 'additional_tools')
    actual = next(x for x in observations if x.get('kind') == 'p4-exec-inventory')
    direct = sorted(f'{ns["name"]}.{tool["name"]}' for ns in additional['tools'] for tool in ns.get('tools', []))
    nested = sorted(x['name'] for x in actual['allTools'])
    declared = sorted(n for ns in additional['tools'] for tool in ns.get('tools', [])
                      for n in re.findall(r'^### `([^`]+)`\s*$', tool.get('description', ''), flags=re.M))
    if nested != declared or len(nested) != len(set(nested)):
        raise ValueError('ALL_TOOLS does not match actual declarations')
    names = direct + ['tools.' + n for n in nested]
    if any(re.search(r'thread|collaboration|memory|codex_tui|mcp__|image_gen|(?:create|get|update)_goal', n) for n in names):
        raise ValueError('forbidden tool in actual catalog')
    missing = next(x for x in observations if x.get('kind') == 'missing-thread-tool')
    if missing.get('unexpectedSuccess') or 'is not a function' not in missing.get('error', ''):
        raise ValueError('thread read tool was not proved uncallable')
    mcp = {}
    for kind, key in [('resources', 'resources'), ('templates', 'resourceTemplates')]:
        value = next(x['result'] for x in observations if x.get('kind') == kind)
        if isinstance(value, str):
            value = json.loads(value)
        # Unwrap MCP TextContent if this runtime returns it instead of a plain result.
        if isinstance(value, dict) and 'content' in value:
            value = json.loads(next(b['text'] for b in value['content'] if b.get('type') == 'text'))
        if not isinstance(value, dict) or value.get(key) != [] or value.get('nextCursor'):
            raise ValueError('MCP inventory is not an empty complete list: ' + kind)
        mcp[kind] = value
    return dict(schema='p4-exec-catalog/v1', directNames=direct, nestedNames=nested,
                toolNamesSha256=names_hash(names), directNamesSha256=names_hash(direct),
                nestedNamesSha256=names_hash(nested), declarations=additional,
                allTools=actual['allTools'], missingThreadTool=missing, mcp=mcp,
                homeAfter=after, rolloutSha256=sha(path.read_bytes()),
                firstContext=dict(baseInstructions=rows[0]['payload']['base_instructions'], responseItems=initial),
                toolCalls=calls, observations=observations)


def collect(binary, node, directory, command, on_start=None):
    directory.mkdir()  # never reuse an inventory home or workspace
    work, home = directory / 'work', directory / 'home'
    work.mkdir()
    (directory / 'tmp').mkdir()
    (directory / 'browser').mkdir()
    require_no_project_configs(work)
    home.mkdir()
    (home / 'proxy').mkdir()
    (home / 'config.toml').write_text(render(home, work, node, binary))
    before = require_empty_home(home)
    auth_link(home)
    argv = exec_argv(binary, work, INVENTORY_PROMPT)
    if on_start:
        on_start()
    result = command(argv, work, environment(home, node), timeout=300)
    (directory / 'invocation.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    if result['exitCode'] or result['timedOut'] or result.get('cleanupIncomplete'):
        raise ValueError('inventory exec failed: ' + result['stderr'][-1000:])
    catalog = catalog_from_home(home)
    return dict(homeBefore=before, configText=(home / 'config.toml').read_text(),
                configSha256=sha((home / 'config.toml').read_bytes()), invocation=result, catalog=catalog)


def validate(receipt, version, binary):
    value = json.loads(receipt.read_text())
    if (value.get('schema') != 'p4-exec-acceptance/v1' or value.get('route') != ROUTE or
            value.get('scope') != SCOPE or value.get('status') != 'ACCEPTED' or
            value.get('conditions') != {str(n): 'PASS' for n in (1, 2, 3)}):
        raise ValueError('ACCEPTANCE_MISMATCH: route/scope/conditions')
    if value.get('environmentConditions') != dict(privateTmp='PASS', browserOnly='PASS', offlineBrowser='PASS'):
        raise ValueError('ACCEPTANCE_MISMATCH: environmentConditions')
    if value.get('codexVersion') != version:
        raise ValueError('ACCEPTANCE_MISMATCH: codexVersion')
    if value.get('configSha256') != sha(TEMPLATE.read_bytes()):
        raise ValueError('ACCEPTANCE_MISMATCH: configSha256')
    if value.get('binarySha256') != sha(binary.read_bytes()):
        raise ValueError('ACCEPTANCE_MISMATCH: binarySha256')
    return value


def validate_catalog(accepted, catalog):
    if catalog['toolNamesSha256'] != accepted.get('toolNamesSha256'):
        raise ValueError('ACCEPTANCE_MISMATCH: actual toolNamesSha256')
