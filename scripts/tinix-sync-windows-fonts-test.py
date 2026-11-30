# [TINIX] Kiểm tra đồng bộ trên thư mục tạm, không đăng ký font thật.
import contextlib
import importlib.util
import io
import os
from pathlib import Path
import sys
import tempfile
from unittest import mock
from fontTools.ttLib import TTFont

spec = importlib.util.spec_from_file_location('sync_fonts', Path(__file__).with_name('tinix-sync-windows-fonts.py'))
sync = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync)
source = Path(os.environ['TINIX_FONT_DIR'])
fixture = next(source.glob('*.ttf'))
with tempfile.TemporaryDirectory() as temp:
    root = Path(temp)
    font = TTFont(str(fixture))
    for record in font['name'].names:
        if record.nameID in (1, 4):
            record.string = 'Tinix Sync Test Unique'.encode(record.getEncoding(), errors='replace')
    font.save(str(root / 'sample.ttf'))
    font.close()
    env = {'TINIX_FONT_DIR': str(root), 'LOCALAPPDATA': str(root / 'local')}
    with mock.patch.dict(os.environ, env), mock.patch.object(sync, 'installed_names', return_value=set()), mock.patch.object(sys, 'argv', ['sync', '--dry-run']), contextlib.redirect_stdout(io.StringIO()):
        assert sync.main() == 0
        assert not (root / 'local').exists(), 'dry-run wrote files'
    with mock.patch.dict(os.environ, env), mock.patch.object(sync, 'installed_names', return_value={'tinix sync test unique'}), mock.patch.object(sys, 'argv', ['sync', '--dry-run']), contextlib.redirect_stdout(io.StringIO()) as output:
        assert sync.main() == 0
        assert 'đã có/trùng tên: 1' in output.getvalue()
    (root / 'broken.otf').write_bytes(b'invalid')
    with mock.patch.dict(os.environ, env), mock.patch.object(sync, 'installed_names', return_value=set()), mock.patch.object(sys, 'argv', ['sync', '--dry-run']), contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        assert sync.main() == 1
print('Font sync dry-run tests passed')
