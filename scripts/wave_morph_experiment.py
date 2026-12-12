"""Offline wave midpoint experiment, using desktop Character-visual-QA ZIP.
Usage: python scripts/wave_morph_experiment.py artifact.zip output-dir
Requires numpy, scipy, opencv-python, Pillow. Not used in runtime.
"""
import argparse, io, zipfile
from pathlib import Path
import numpy as np
import cv2
from PIL import Image, ImageDraw
from scipy.spatial import Delaunay

LANDMARKS = {
    'classic': [(97,47,19,30),(95,75,12,25),(94,98,3,20),(91,126,0,13),(89,139,3,8),(118,113,3,7)],
    'comic': [(90,22,25,48),(91,53,18,40),(89,80,5,32),(87,109,0,24),(88,125,1,20),(119,106,2,10)],
    'core': [(98,30,20,38),(98,52,15,32),(94,71,4,30),(89,100,0,22),(88,117,1,14),(120,97,2,8)],
}

def morph(im, hero, f=.5):
    if im.shape != (400,320,4) or hero not in LANDMARKS or not 0 <= f <= 1:
        raise ValueError('Invalid source or interpolation fraction')
    if f == 0:
        return im.copy()
    h,w=im.shape[:2]
    x0,x1,y0,y1=36,145,0,180
    pts={}
    for x in range(x0,x1+1,12):
        for y in (y0,y1): pts[(x,y)]=(0,0)
    for y in range(y0,y1+1,12):
        for x in (x0,x1): pts[(x,y)]=(0,0)
    for p in [(x0,y1),(x1,y0),(x1,y1)]: pts[p]=(0,0)
    for x,y,dx,dy in LANDMARKS[hero]:
        for shift in (-19,0,19):
            xx=x+shift
            if x0<xx<x1: pts[(xx,y)]=(dx*f,dy*f)
    for y in (55,95,120,150): pts[(139,y)]=(0,0)
    src=np.array(list(pts),np.float64)
    dst=src+np.array(list(pts.values()))
    tri=Delaunay(dst)
    yy,xx=np.mgrid[y0:y1+1,x0:x1+1]
    q=np.column_stack([xx.ravel(),yy.ravel()])
    ids=tri.find_simplex(q)
    if np.any(ids<0): raise ValueError('Mesh does not cover target region')
    t=tri.transform[ids]
    b=np.einsum('ijk,ik->ij',t[:,:2,:],q-t[:,2,:])
    b=np.column_stack([b,1-b.sum(1)])
    mapped=np.einsum('ij,ijk->ik',b,src[tri.simplices[ids]])
    mx,my=np.meshgrid(np.arange(w,dtype=np.float32),np.arange(h,dtype=np.float32))
    mx[y0:y1+1,x0:x1+1]=mapped[:,0].reshape(yy.shape)
    my[y0:y1+1,x0:x1+1]=mapped[:,1].reshape(yy.shape)
    a=im[:,:,3:4].astype(np.float32)/255
    pre=np.concatenate([im[:,:,:3]*a,im[:,:,3:4].astype(np.float32)],axis=2)
    warp=cv2.remap(pre,mx,my,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)
    wa=warp[:,:,3:4]
    out=np.concatenate([np.divide(warp[:,:,:3]*255,wa,out=np.zeros_like(warp[:,:,:3]),where=wa>0),wa],2).round().clip(0,255).astype(np.uint8)
    result=im.copy()
    result[y0:y1+1,x0:x1+1]=out[y0:y1+1,x0:x1+1]
    return result

def main():
    p=argparse.ArgumentParser()
    p.add_argument('archive',type=Path)
    p.add_argument('output',type=Path)
    args=p.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    sheet=Image.new('RGB',(960,1250),'#20252c')
    d=ImageDraw.Draw(sheet)
    with zipfile.ZipFile(args.archive) as z:
        def load(h,i):
            return Image.open(io.BytesIO(z.read(f'v5-{h}-wave-{i}.png'))).convert('RGBA')
        for i,h in enumerate(LANDMARKS):
            prep,raised=load(h,1),load(h,2)
            source=np.array(raised)
            pixels=morph(source,h)
            mask=np.ones((400,320),bool)
            mask[:181,36:146]=False
            assert np.array_equal(source[mask],pixels[mask])
            assert np.any(source!=pixels)
            mid=Image.fromarray(pixels)
            mid.save(args.output/f'wave-mid-{h}.png')
            for j,im in enumerate([prep,mid,raised]):
                sheet.paste(im,(j*320,i*410+20),im)
            d.text((10,i*410+5),h,fill='white')
    for j,t in enumerate(['PREPARATION','EXPERIMENTAL MIDPOINT','RAISED']):
        d.text((j*320+70,1235),t,fill='white')
    sheet.save(args.output/'wave-morph-preview.png')

if __name__=='__main__':
    main()
