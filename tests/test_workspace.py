from unittest.mock import AsyncMock
import asyncio
import pytest

from workspace import files, git_args, inputs, local, workspace
from bridge import Bridge, event_data


def test_project_tree(tmp_path):
    (tmp_path/'one').mkdir()
    (tmp_path/'one'/'demo.py').write_text('pass')
    for folder in ('.git','.codex','node_modules'):
        (tmp_path/folder).mkdir()
    assert files(tmp_path, '', '') == [['one', True]]
    assert files(tmp_path, '', 'demo') == [[str((tmp_path/'one'/'demo.py').relative_to(tmp_path)), False]]
    for path in ('../outside', '.codex/config.toml', '.git/config'):
        with pytest.raises(ValueError):
            local(tmp_path, path)


def test_git(tmp_path):
    assert git_args(tmp_path,'stage','-a')[-2:] == ['--','-a']
    assert '--literal-pathspecs' in git_args(tmp_path,'restore','a')
    for bad in ['--force','../test','a&&b']:
        with pytest.raises(ValueError):
            git_args(tmp_path, 'switch',bad)
    with pytest.raises(ValueError):
        git_args(tmp_path,'restore','.')


def test_attachments():
    url='data:image/png;base64,QQ=='
    assert inputs(dict(text='hi',images=[url]))[-1]=={'type':'image','url':url}
    with pytest.raises(ValueError):
        inputs(dict(text='',images=['https://example.com/']))


def test_manual_terminal(tmp_path):
    call=AsyncMock()
    asyncio.run(workspace(call,dict(op='terminal',arg='echo OK',process='a',cwd=str(tmp_path))))
    name,p=call.await_args.args
    assert name=='command/exec' and p['streamStdoutStderr'] and p['processId']=='a'
    assert event_data(dict(method='command/exec/outputDelta',params={'processId':'a'}))['data']['processId']=='a'
    asyncio.run(workspace(call,dict(op='terminate',process='a')))
    call.assert_awaited_with('command/exec/terminate',{'processId':'a'})


def test_read_only(tmp_path):
    b=Bridge(AsyncMock())
    b.rpc=AsyncMock()
    b.rpc.call.return_value={'thread':{'turns':[]}}
    asyncio.run(b.handle('new',dict(cwd=str(tmp_path),model='test',readOnly=True)))
    assert b.rpc.call.await_args.args[1]['sandbox']=='read-only'
