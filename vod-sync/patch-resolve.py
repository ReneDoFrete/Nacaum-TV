from pathlib import Path
from datetime import datetime
import shutil
p=Path(__file__).resolve().parent/'vod-server.py'
s=p.read_text()
marker="            if u.path == '/stream':"
if "if u.path == '/resolve':" not in s:
    assert s.count(marker)==1, 'Servidor incompatível'
    block='''            if u.path == '/resolve':
                sid = q.get('id', [''])[0]
                row = db.execute('SELECT url FROM sources WHERE id=? LIMIT 1', (sid,)).fetchone()
                if not row:
                    return self.send_json({}, 404)
                parts = urllib.parse.urlsplit(row['url']).path.strip('/').split('/')
                if len(parts) < 4 or parts[0].lower() not in ('movie', 'series', 'serie'):
                    return self.send_json({}, 400)
                kind = 'movie' if parts[0].lower() == 'movie' else 'series'
                player = 'VouVer%20Player' if kind == 'movie' else 'Vouver%20Player'
                url = 'http://crm1.cc/' + kind + '/' + '/'.join(parts[1:]) + '?vouver_player=' + player
                return self.send_json({'url': url})

'''
    s=s.replace(marker,block+marker,1)
s='\n'.join(line for line in s.split('\n') if "print('[VOD URL FINAL]'" not in line and "print('[VOD STREAM] URL:'" not in line)
compile(s,str(p),'exec')
backup=p.with_name(p.name+'.bak-'+datetime.now().strftime('%Y%m%d-%H%M%S'))
shutil.copy2(p,backup)
p.write_text(s)
print('Resolver instalado; backup:',backup)
