"""Build same-instrumentation baseline and candidate static-only LAN roots."""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import tarfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
INPUTS = ('frontend', 'sounds', 'parallax/parallax-demo/assets')
OVERLAY = (
    'src/App.jsx',
    'src/components/QuestDiagnosticExport.jsx',
    'src/experience/questDiagnostics.js',
    'src/experience/gateProbe.js',
    'tools/quest-diagnostic-hooks.js',
    'vite.config.js',
)


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def copy_candidate(target):
    digest = hashlib.sha256()
    names = git('ls-files', '-z', '-c', '-o', '--exclude-standard', '--', *INPUTS)
    for name in sorted(set(os.fsdecode(names).split('\0')) - {''}):
        path = Path(name)
        source = ROOT / path
        if any(part.startswith('.env') for part in path.parts) or source.is_symlink() or not source.is_file():
            continue
        data = source.read_bytes()
        digest.update(os.fsencode(name) + b'\0' + hashlib.sha256(data).digest())
        destination = target / path
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(data)
    return digest.hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='New output directory for the isolated static directories')
    parser.add_argument('--baseline', default='1ff3ac7f15f4b8b9db38726387ae492f98e6aeeb')
    parser.add_argument('--candidate-only', action='store_true')
    options = parser.parse_args()
    output = options.output.resolve()
    output.mkdir(parents=True, exist_ok=False)
    baseline = git('rev-parse', '--verify', options.baseline + '^{commit}').decode().strip()
    head = git('rev-parse', 'HEAD').decode().strip()

    with tempfile.TemporaryDirectory(dir=output.parent, prefix='quest-build-') as temporary:
        working = Path(temporary)
        source = working / 'candidate'
        fingerprint = copy_candidate(source)
        baseline_source = working / 'baseline'
        baseline_source.mkdir()
        archive = working / 'baseline.tar'
        with archive.open('wb') as file:
            subprocess.run(['git', 'archive', baseline, *INPUTS], cwd=ROOT, stdout=file, check=True)
        with tarfile.open(archive) as file:
            for member in file:
                path = Path(member.name)
                if path.is_absolute() or '..' in path.parts or not (member.isfile() or member.isdir()):
                    raise SystemExit(f'Unsupported baseline file: {member.name}')
                if not any(part.startswith('.env') for part in path.parts):
                    file.extract(member, baseline_source)
        for path in OVERLAY:
            shutil.copyfile(source / 'frontend' / path, baseline_source / 'frontend' / path)

        builds = [('candidate', source, head)]
        if not options.candidate_only:
            builds.append(('baseline', baseline_source, baseline))
        for label, tree, commit in builds:
            frontend = tree / 'frontend'
            (frontend / 'node_modules').symlink_to(ROOT / 'frontend' / 'node_modules', target_is_directory=True)
            destination = working / f'{label}-compiled'
            env = {
                'PATH': os.environ['PATH'],
                'NODE_ENV': 'production',
                'VITE_PARALLAX_INTRO': 'true',
                'VITE_CONTACT_API_URL': '/api/contact',
                'VITE_HIGH_SCORES_API_URL': '/api/high-scores',
                'VITE_QUEST_BUILD_LABEL': label,
                'VITE_QUEST_BUILD_COMMIT': commit,
                'VITE_QUEST_SOURCE_FINGERPRINT': fingerprint if label == 'candidate' else '',
            }
            subprocess.run(
                ['node', 'node_modules/vite/bin/vite.js', 'build', '--mode', 'quest-diagnostics', '--outDir', str(destination)],
                cwd=frontend, env=env, check=True,
            )
            subprocess.run(
                [os.sys.executable, str(ROOT / 'frontend/tools/serve-quest-diagnostics.py'),
                 'stage', str(destination), str(output / label)],
                check=True,
            )
    metadata = {'candidate': {'baseCommit': head, 'sourceFingerprint': fingerprint}}
    if not options.candidate_only:
        metadata['baseline'] = {'commit': baseline}
    (output / 'build-identities.json').write_text(json.dumps(metadata, indent=2) + '\n')
    print(json.dumps(metadata, indent=2))


if __name__ == '__main__':
    main()
