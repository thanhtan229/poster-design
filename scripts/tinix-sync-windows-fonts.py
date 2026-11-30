# [TINIX] Đồng bộ font cục bộ sang tài khoản Windows, không sửa font đã cài.
import argparse
import ctypes
import hashlib
import os
from pathlib import Path
import shutil
import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

try:
    import winreg
    from fontTools.ttLib import TTFont
except ImportError as error:
    sys.exit('Cần Windows và Python có fontTools (và brotli để đọc WOFF2): ' + str(error))

REG_PATH = r'Software\Microsoft\Windows NT\CurrentVersion\Fonts'
ROOT = Path(__file__).resolve().parent.parent


def installed_names():
    names = set()
    for hive in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
        try:
            with winreg.OpenKey(hive, REG_PATH) as key:
                for index in range(winreg.QueryInfoKey(key)[1]):
                    name, _, _ = winreg.EnumValue(key, index)
                    names.add(name.rsplit(' (', 1)[0].casefold())
        except FileNotFoundError:
            pass
    return names


def main():
    parser = argparse.ArgumentParser(description='Đồng bộ font TinixPoster vào Windows cho tài khoản hiện tại.')
    parser.add_argument('--dry-run', action='store_true', help='Chỉ xem trước, không ghi vào Windows')
    args = parser.parse_args()
    source = Path(os.environ.get('TINIX_FONT_DIR', ROOT / 'service' / 'static' / 'fonts'))
    if not source.is_dir():
        sys.exit('Không tìm thấy thư mục font: ' + str(source))
    files = sorted(p for p in source.rglob('*') if p.is_file() and p.suffix.lower() in ('.ttf', '.otf', '.woff', '.woff2'))
    if not files:
        sys.exit('Không tìm thấy font TTF, OTF, WOFF hoặc WOFF2 trong ' + str(source))
    known = installed_names()
    destination = Path(os.environ['LOCALAPPDATA']) / 'Microsoft' / 'Windows' / 'Fonts'
    added = skipped = failed = 0
    for source_file in files:
        font = None
        try:
            font = TTFont(str(source_file))
            name = font['name'].getDebugName(4) or font['name'].getDebugName(1)
            if not name:
                raise ValueError('thiếu tên font')
            if name.casefold() in known:
                skipped += 1
                continue
            ext = '.otf' if 'CFF ' in font or 'CFF2' in font else '.ttf'
            target = destination / ('TinixPoster-' + hashlib.sha256(source_file.read_bytes()).hexdigest()[:20] + ext)
            if args.dry_run:
                print('Sẽ cài: {} ({})'.format(name, source_file.name))
            else:
                destination.mkdir(parents=True, exist_ok=True)
                # Không ghi đè tệp đã tồn tại, kể cả khi cùng tên hash.
                if target.exists():
                    raise FileExistsError('tệp đích đã tồn tại, cần kiểm tra: ' + str(target))
                try:
                    if source_file.suffix.lower() in ('.woff', '.woff2'):
                        font.flavor = None
                        font.save(str(target))
                    else:
                        shutil.copyfile(str(source_file), str(target))
                    if not ctypes.windll.gdi32.AddFontResourceW(str(target)):
                        raise OSError('Windows từ chối font')
                    try:
                        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, REG_PATH) as key:
                            winreg.SetValueEx(key, name + ' (TrueType)', 0, winreg.REG_SZ, str(target))
                    except Exception:
                        ctypes.windll.gdi32.RemoveFontResourceW(str(target))
                        raise
                except Exception:
                    if target.exists():
                        target.unlink()
                    raise
                print('Đã cài: ' + name)
            known.add(name.casefold())
            added += 1
        except Exception as error:
            failed += 1
            print('Lỗi {}: {}'.format(source_file, error), file=sys.stderr)
        finally:
            if font is not None:
                font.close()
    if added and not args.dry_run:
        ctypes.windll.user32.SendMessageTimeoutW(0xffff, 0x001d, 0, 0, 2, 5000, None)
    print('{}: {}; đã có/trùng tên: {}; lỗi: {}'.format('Sẽ cài' if args.dry_run else 'Đã cài', added, skipped, failed))
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
