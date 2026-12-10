from pathlib import Path
from datetime import datetime
import shutil
p=Path(__file__).resolve().parent/'vod-server.py'
s=p.read_text()
marker="            if u.path == '/catalog':"
if "if u.path == '/version':" not in s:
    assert s.count(marker)==1, 'Servidor incompatível'
    s=s.replace(marker,"""            if u.path == '/version':
                row = db.execute("SELECT value FROM settings WHERE key='m3u_signature'").fetchone()
                return self.send_json({'version': row[0] if row else None})

"""+marker,1)
    compile(s,str(p),'exec')
    shutil.copy2(p,p.with_name(p.name+'.bak-'+datetime.now().strftime('%Y%m%d-%H%M%S')))
    p.write_text(s)
print('Version endpoint ready')
