"""Desde la raíz del proyecto, después de pnpm build. Sólo lectura."""
from pathlib import Path
from collections import Counter
from math import prod
import json, struct, gzip, re

def report(label, files):
    files = set(files)
    print(label, len(files), round(sum(p.stat().st_size for p in files)/2**20, 3), 'MiB')

root = Path('dist')
assert (root/'index.html').is_file()
files = [p for p in root.rglob('*') if p.is_file() and 'impresion' not in p.parts]
report('dist sin impresion', files)
for ext in ['.png','.glb','.bin','.webp','.mp3']:
    report(ext, (p for p in files if p.suffix == ext))
report('revisar', (p for p in files if set(p.parts)&{'anims','tripo','referencia'} or
                   ('3d' in p.parts and p.stem.startswith(('vista_', 'giro_', 'comparacion')))))
pairs = {gzip.decompress(p.read_bytes()) for p in (root/'packed').glob('*.bin')}
report('glb con copia gzip', (p for p in files if p.suffix=='.glb' and p.read_bytes() in pairs))
def size(data):
    assert data.startswith(b'\x89PNG')
    return struct.unpack_from('>II',data,16)
def sheets(name, paths):
    paths = {Path('assets')/p for p in paths}
    report(name, paths)
    print('RGBA8 base MiB', round(sum(prod(size(p.read_bytes()))*4 for p in paths)/2**20,2))
for name in ['realista/Realista','chonchon/Chonchon','nahuel/Nahuel','machi/data']:
    sheets(name, re.findall(r"src: '([^']+\.png)'",Path('src/'+name+'.ts').read_text()))
cabral=Path('src/machi/data.ts').read_text()
sheets('cabral', ['cabral/'+('trote_' if kind=='Trot' else '')+file+'.png' for kind,file in re.findall(r"cabral(Trot|Sheet)\('([^']+)'",cabral)])
sheets('tropa', ['tropa/'+a+'_'+b+'.png' for a,b in re.findall(r"sheet\('([^']+)', '([^']+)'",Path('src/tropa/looks.ts').read_text())])
for p in sorted(Path('assets').glob('*/3d/*animado.glb')):
    raw=p.read_bytes()
    end=20+struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:end])
    primitives=[prim for mesh in doc['meshes'] for prim in mesh['primitives']]
    triangles=sum(doc['accessors'][prim.get('indices',prim['attributes']['POSITION'])]['count']//3 for prim in primitives if prim.get('mode',4)==4)
    images=Counter()
    for image in doc.get('images',[]):
        view=doc['bufferViews'][image['bufferView']]
        start=end+8+view.get('byteOffset',0)
        images[size(raw[start:start+24]) if image['mimeType']=='image/png' else image['mimeType']]+=1
    print(p.name, 'primitivas', len(primitives), 'triángulos',triangles,'imágenes',dict(images))
