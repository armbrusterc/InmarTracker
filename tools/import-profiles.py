"""Run with an InmarScope checkout path to update the surveyed frequency facts."""
import json
from pathlib import Path
import sys

profiles = {}
for key, norad, name in [
    ('3f5', 25153, '3-F5'), ('4f1', 28628, '4-F1'), ('4f2', 28899, '4-F2'),
    ('4f3', 33278, '4-F3'), ('af1', 39215, 'Alphasat'), ('f1', 50319, '6-F1')
]:
    file = Path(sys.argv[1]) / 'bandplans/satellite' / ('inmarsat-' + key + '.json')
    data = json.loads(file.read_text())
    assert name in data['name'].replace('I-', '') or name.replace('-', '') in data['name']
    p, voice, egc = [], [], []
    for band in data['bands']:
        hz = round(band['frequency'] * 1000000)
        rate = band.get('baud')
        if rate in (600, 1200, 10500):
            p.append([hz, rate])
        elif rate == 8400:
            voice.append(hz)
        elif band.get('decoder') == 'egc':
            egc.append(hz)
        else:
            raise ValueError(band)
    profiles[norad] = dict(name=name, historical=key == '4f1', source=data['source'],
                           file=file.name, p=sorted(p), voice=sorted(voice), egc=egc)
    for field, key in [('license', 'sourceLicense'), ('source_credit', 'sourceCredit')]:
        if field in data:
            profiles[norad][key] = data[field]
Path('profiles.json').write_text(json.dumps(profiles, indent=2) + '\n')
