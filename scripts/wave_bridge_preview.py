"""Build the approved wave midpoint comparison from a desktop QA archive.
Run wave_morph_experiment.py first. No runtime changes.
Usage: python scripts/wave_bridge_preview.py artifact.zip midpoint-dir output.html
"""
import argparse, base64, json, zipfile
from pathlib import Path
NAMES={'Классический':'classic','Комикс':'comic','Реалистичный атлет':'core'}
def main():
    p=argparse.ArgumentParser()
    p.add_argument('archive',type=Path)
    p.add_argument('midpoints',type=Path)
    p.add_argument('output',type=Path)
    args=p.parse_args()
    with zipfile.ZipFile(args.archive) as z:
        html=z.read('full-arm-motion-comparison.html').decode('utf-8')
    start=html.index('const items=')+len('const items=')
    items,end=json.JSONDecoder().raw_decode(html[start:])
    assert {i['name'] for i in items}==set(NAMES)
    for item in items:
        old=item['after'][:]
        assert len(old)==37
        new=old[:]
        data=(args.midpoints/('wave-mid-'+NAMES[item['name']]+'.png')).read_bytes()
        uri='data:image/png;base64,'+base64.b64encode(data).decode('ascii')
        new[3]=new[34]=uri
        assert new[0]==old[0] and new[-1]==old[-1]
        item['before']=old
        item['after']=new
    html=html[:start]+json.dumps(items,ensure_ascii=False,separators=(',',':'))+html[start+end:]
    html=html.replace('Слева локоть и кисть 5.1.30, справа добавлено согласованное движение плеча.','Слева текущая анимация, справа добавлена согласованная промежуточная поза.')
    args.output.write_text(html,encoding='utf-8')
if __name__=='__main__':
    main()
