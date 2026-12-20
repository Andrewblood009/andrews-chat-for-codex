import asyncio
import json
import re
from pathlib import Path
from unittest.mock import AsyncMock, Mock

import pytest

import voice


def test_catalogs():
    static = Path(__file__).resolve().parents[1] / 'static'
    catalogs = {p.stem: json.loads(p.read_text('utf8').removeprefix('export default '))
                for p in (static / 'i18n').glob('*.js')}
    assert set(catalogs) == voice.LANGUAGES - {'de'}
    for labels in catalogs.values():
        assert labels.keys() == catalogs['en'].keys()
        assert all(value.strip() for value in labels.values())
    for module in static.glob('*.js'):
        if module.name in {'md.js', 'highlight.js'}:
            continue
        keys = re.findall(r"\bt\('([^']+)'", module.read_text('utf8'))
        assert set(keys) <= catalogs['en'].keys()


@pytest.mark.parametrize('code', sorted(voice.LANGUAGES | {'unknown'}))
def test_dictation_language(monkeypatch, tmp_path, code):
    (tmp_path / 'model.bin').touch()
    monkeypatch.setattr(voice, 'MODEL', tmp_path)
    recognize = Mock(return_value='OK')
    monkeypatch.setattr(voice, 'recognize', recognize)
    request = Mock(host='127.0.0.1', headers={'Origin': 'http://127.0.0.1'},
                   content_type='application/octet-stream', query={'lang': code},
                   read=AsyncMock(return_value=b'audio'))
    assert asyncio.run(voice.dictate(request)).status == 200
    recognize.assert_called_once_with(b'audio', 'de' if code == 'unknown' else code)
