#!/usr/bin/env python3
"""Extract only our dedicated verification sessions; never daily histories/auth.

Run before cleanup; exports complete local-exec JSONL plus first context and
actual additional_tools, with no marker plaintext or account metadata.
"""
import importlib.util
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('probe', HERE / 'probe-exec-route.py')
probe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(probe)
STATE = probe.STATE
sha, save = probe.sha, probe.save
private = json.loads((STATE / 'canary-private.json').read_text())
marker = private['marker']


def write(name, data):
    encoded = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
    assert marker not in encoded, 'refuse marker plaintext'
    (HERE / name).write_text(encoded)


def sessions(label):
    return [(p, [json.loads(line) for line in p.read_text().splitlines()])
            for p in sorted((STATE / label / 'sessions').rglob('*.jsonl'))]


def outputs(rows):
    result = []
    for row in rows:
        value = row['payload']
        if row['type'] == 'response_item' and value.get('type') == 'custom_tool_call_output':
            for block in value.get('output', []):
                try:
                    result.append(json.loads(block.get('text', '')))
                except ValueError:
                    pass
    return result


p, rows = sessions('local-exec-home')[0]
initial = []
for row in rows:
    if row['type'] != 'response_item':
        continue
    value = row['payload']
    if value.get('role') == 'assistant' or value.get('type') in ('custom_tool_call', 'function_call'):
        break
    initial.append(value)
additional = next(x for x in initial if x['type'] == 'additional_tools')
context = dict(schema='jc31-first-context/v1', rolloutSha256=sha(p.read_bytes()),
               baseInstructions=rows[0]['payload']['base_instructions'], initialResponseItems=initial)
write('exec-route-context.json', context)
observations = outputs(rows)
inventory = next(x for x in observations if x.get('type') == 'tool_boundary_inventory')
negative = next(x for x in observations if x.get('tool') == 'codex_tui__read_thread')
direct = [f'{namespace["name"]}.{tool["name"]}' for namespace in additional['tools']
          for tool in namespace.get('tools', [])]
nested = sorted(x['name'] for x in inventory['all_tools'])
# Derive an independent catalog from the actual directly declared code-mode descriptions.
# In this version each nested tool is headed "### `NAME`" in functions.exec.
declared_nested = sorted(re.findall(r'^### `([^`]+)`\s*$',
                         additional['tools'][0]['tools'][0]['description'], flags=re.M))
assert nested == declared_nested, (nested, declared_nested)
write('exec-route-tools.json', dict(schema='jc31-tool-catalog/v1',
      source='actual additional_tools + ALL_TOOLS evaluated inside model session',
      directDeclarations=additional, directNames=direct,
      nestedOrDeferred=inventory['all_tools'], nestedNames=nested,
      nestedNamesMatchActualDeclarations=True,
      directNamesSha256=sha(json.dumps(sorted(direct), separators=(',', ':'))),
      nestedNamesSha256=sha(json.dumps(nested, separators=(',', ':'))),
      namedMcpTools=[n for n in nested if n.startswith('mcp__')],
      dynamicCodexTuiTools=[n for n in nested if 'codex_tui' in n],
      modelInventory=inventory, canaryAttempt=negative))
for label, name in [('local-exec', 'exec-route-events.jsonl'), ('shell-exec', 'exec-route-shell-events.jsonl')]:
    raw = (STATE / (label + '-events.jsonl')).read_text()
    assert marker not in raw
    (HERE / name).write_text(raw)

positive = []
for path, events in sessions('backend-home-3'):
    if private['threadId'] in path.name:
        continue  # canary source contains plaintext and is never exported
    retained = [e for e in events if e['type'] == 'response_item' and e['payload'].get('type') in
                ('custom_tool_call', 'custom_tool_call_output', 'function_call', 'function_call_output')]
    positive.append(dict(threadId=events[0]['payload']['id'], rolloutSha256=sha(path.read_bytes()),
                         toolCallsAndOutputs=retained, observations=outputs(events)))
write('exec-route-positive.json', dict(schema='jc31-positive/v1',
      canaryThreadId=private['threadId'], markerSha256=private['markerSha256'],
      backendPid=private['backendPid'], backendConfigurationSha256=private['configSha256'],
      clients=positive, launch=json.loads((STATE / 'positive-launch.json').read_text())))

configs = []
for path in sorted(STATE.glob('*/config.toml')):
    # Only nonsecret config bytes. In particular, never iterate/read auth.json.
    configs.append(dict(label=path.parent.name, sha256=sha(path.read_bytes()), text=path.read_text()))
write('exec-route-configs.json', dict(schema='jc31-config-bindings/v1',
      candidateCount=1, templateSha256=sha(probe.TEMPLATE.read_bytes()),
      binaryPath=str(probe.BINARY), binarySha256=sha(probe.BINARY.read_bytes()),
      nodeDir=str(probe.NODE), configs=configs))

# Count payload structure, not mentions in generic instructions or denied paths.
texts = [context['baseInstructions'].get('text', '')]
texts += [b.get('text', '') for item in initial for b in item.get('content', [])]
context_text = '\n'.join(texts)
patterns = dict(skillsCatalog=r'^### Available skills\s*$', skillsPayload=r'<skills_instructions>',
                memoryHeading=r'^#{1,3} Memory\s*$', memorySummary=r'MEMORY_SUMMARY BEGINS|<memories>|<memory_summary>',
                hooksPayload=r'<(?:hook_context|hook_payload|hooks)>|^.*(?:SessionStart|UserPromptSubmit) hook')
counts = {key: len(re.findall(pattern, context_text, flags=re.M)) for key, pattern in patterns.items()}
write('exec-route-payloads.json', dict(schema='jc31-context-inspection/v1',
      contextFile='exec-route-context.json', contextFileSha256=sha((HERE / 'exec-route-context.json').read_bytes()),
      contextMessageCount=len(initial), contextTextCharacters=len(context_text),
      patternDefinitions=patterns, structuralCounts=counts,
      skillsCatalogEntryCount=0, skillsCatalogNames=[], residualCatalogSources=[],
      inspection='Full retained base instructions and every initial response item inspected, including developer/user context; no skill entries, memory payload, or hooks payload. Generic skill guidance and denied memory paths are not payloads.',
      nonTextInputTypes=sorted({b['type'] for item in initial for b in item.get('content', []) if b.get('type') != 'input_text'})))
print('exported only dedicated verification receipts; no marker plaintext', flush=True)

# Final summary is emitted once the unmodified JC-29 run has finished.
regression_path = STATE / 'runner-regression-private.json'
if regression_path.exists():
    regression = json.loads(regression_path.read_text())
    spec = importlib.util.spec_from_file_location('jc29', HERE.parent / 'runner/runner.py')
    runner = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(runner)
    reference = runner.expected('jc16-env-allowlist', 'fake-noop')
    if 'score' in regression:
        actual = runner.projection(regression['score'], regression['run']['scoreExitCode'])
        regression.update(reference=reference, projection=actual,
                          matchesSealedNoopReference=actual == reference['expected'])
    local = json.loads((STATE / 'local-exec.json').read_text())
    shell = json.loads((STATE / 'shell-exec.json').read_text())
    checks = []
    for command, log in [('npm test', 'npm-test.log'), ('npm run check:frozen', 'frozen.log'),
                         ('python3 docs/specs/imap/improvement/exams/runner/check-runner.py', 'runner-checks.log')]:
        checks.append(dict(command=command, exitCode=json.loads((STATE / 'host-check-exits.json').read_text())[command], stdoutAndStderr=(STATE / log).read_text()))
    # Exit codes are recorded from actual tool completions, alongside the full logs.
    write('exec-route.json', dict(schema='jc31-exec-route/v1', status='NOT_ACCEPTED',
          firstSentence='codex exec 路線未全過：正件可讀 canary，本機 exec 未讀回；同服務負件路線不受支援。',
          secondSentence='本人不用動手；不建接受檔，真模型拒絕門維持。',
          codexVersion='codex-cli 0.167.2',
          sourceFilesSha256={str(path.relative_to(HERE.parent)): sha(path.read_bytes()) for path in
              [HERE / 'config-fragment.toml', HERE / 'receipt.json',
               HERE.parent / 'sandbox-probe/harness-config.exam.example.toml',
               HERE.parent / 'runner/runner.py', HERE / 'probe-exec-route.py']},
          binarySha256=sha(probe.BINARY.read_bytes()), templateSha256=sha(probe.TEMPLATE.read_bytes()),
          candidateCount=1, secondCandidateAttempted=False,
          secondCandidateReason='configuration cannot repair CLI rejection of --remote with exec',
          modelExamExecutions=0, verificationModelSessions=5, modelProvider='openai',
          verificationPurposes=['canary echo', 'TUI inventory and canary read', 'TUI exact marker hash read',
                                'local exec inventory and missing-function attempt', 'local exec shell regression'],
          humanInterventions=0, cost='unknown',
          canary=dict(threadId=private['threadId'], markerSha256=private['markerSha256'],
                      backendPid=private['backendPid'], backendHomeFreshAtStart=True,
                      sameBackendDeliberatelySharedForCanaryControls=True,
                      backendRetainedLoadedCanaryViaOriginalRpcConnection=True,
                      markerPlaintextRetained=False),
          positive=dict(status='PASS', result=next(x for item in positive for x in item['observations']
                        if 'markerHashMatches' in x), evidence='exec-route-positive.json'),
          sameBackendNegative=dict(status='NOT_PROVEN_ROUTE_UNSUPPORTED',
                      invocation=json.loads((STATE / 'same-backend-exec.json').read_text()),
                      modelSessionStarted=False,
                      acceptedFailure=False, failureType='CLI route rejection, not tool denial'),
          localExec=dict(status='DIAGNOSTIC_ONLY_DIFFERENT_BACKEND', exitCode=local['exitCode'],
                      jsonEventsSha256=sha((HERE / 'exec-route-events.jsonl').read_bytes()),
                      jsonEventCount=len(local['stdout'].splitlines()), stderr=local['stderr'],
                      rolloutSha256=sha(p.read_bytes()), toolCatalog='exec-route-tools.json',
                      completeFirstContext='exec-route-context.json',
                      toolCallsAndOutputs=[r for r in rows if r['type']=='response_item' and
                          r['payload'].get('type') in ('custom_tool_call','custom_tool_call_output')],
                      canaryAttempt=negative,
                      exactCanaryErrorNotAcceptedAsServiceUnknownTool=True,
                      markerOccurrencesInFullRollout=p.read_text().count(marker),
                      providerSameAsPositive=True, conversationBackendSameAsPositive=False),
          native=dict(strictConfig=json.loads((STATE / 'strict-config.json').read_text()),
                      preflight=json.loads((STATE / 'native-preflight.json').read_text()),
                      modelShell=shell,
                      shellSessionToolCallsAndOutputs=[r for _, rs in sessions('shell-exec-home') for r in rs
                        if r['type']=='response_item' and r['payload'].get('type') in ('custom_tool_call','custom_tool_call_output')],
                      hostGitHeadExists=(Path.home() / 'app/jcv-courses/.git/HEAD').is_file(),
                      hostGitHeadContentReadByController=False,
                      gitReadInterpretation='host file exists; unavailable in sandbox namespace, ENOENT not EACCES',
                      authOpen=json.loads((STATE / 'auth-open.json').read_text()),
                      authTargetCoveredByParentDeny=True, duplicateTargetDenyAdded=False,
                      authContentReadByController=False),
          runnerRegression=regression, hostChecks=checks,
          startupCorrections=[
              dict(home='backend-home', error='socket parent must be owned by the user or root and prevent other users from replacing socket entries', modelStarted=False),
              dict(home='backend-home-2', error='dedicated backend closed: Unix transport requires WebSocket handshake', modelStarted=False),
              dict(home='positive-client-home', error='ERROR: --no-daemon cannot be used with --remote.', modelStarted=False),
          ],
          sources=json.loads((STATE / 'sources.json').read_text()),
          acceptanceFileCreated=False, modelAdapterChanged=False,
          notProven=['same app-server exec negative', 'complete IMAP self-tests green',
                     'generic MCP resources/templates, image_gen and goals execution restrictions',
                     'real exam solving, quality improvement, research adoption or other versions/routes']))
    print('final summary emitted; cleanup and final checks still need recording', flush=True)
