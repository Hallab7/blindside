"""Render two silent viewpoints of one original, deterministic training exercise."""
import argparse
from pathlib import Path
import subprocess
from PIL import Image, ImageDraw

def frame(second, reverse):
    image = Image.new("RGB", (640, 360), "#19352d")
    draw = ImageDraw.Draw(image)
    def project(x, y):
        if reverse:
            x, y = 1-x, 1-y
        return (round(320+(x-.5)*(420+180*y)), round(35+286*y))
    corners = [project(x,y) for x,y in [(0,0),(1,0),(1,1),(0,1)]]
    draw.polygon(corners, fill="#285c46", outline="#b9c8a9", width=3)
    draw.line([project(.5,0),project(.5,1)], fill="#b9c8a9", width=2)
    run = min(1, second/4)
    receiver = (.47,.50)
    support = (.34-.11*run,.66+.12*run)
    front = (.64+.06*run,.35)
    players = [(receiver,"#f0cd60"),(support,"#f0cd60"),(front,"#f0cd60"),((.65,.74),"#f0cd60"),
               ((.53,.46),"#eaa287"),((.62,.44),"#eaa287"),((.48,.67),"#eaa287")]
    for (x,y),colour in sorted(players,key=lambda p:project(*p[0])[1]):
        px,py=project(x,y)
        draw.ellipse((px-6,py-5,px+8,py+5),fill="#183a2f")
        draw.rounded_rectangle((px-5,py-16,px+5,py),radius=3,fill=colour)
        draw.ellipse((px-4,py-22,px+4,py-14),fill="#f3e0be",outline="#27372e")
    if second<2.5:
        start,end,t=(.65,.74),receiver,min(1,second/2)
    else:
        start,end,t=receiver,support,min(1,(second-2.5)/1.6)
    x,y=project(*(a+(b-a)*t for a,b in zip(start,end)))
    draw.ellipse((x-4,y-3,x+4,y+4),fill="#fffce5",outline="#141e16")
    return image

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory",type=Path)
    parser.add_argument("--ffmpeg",default="ffmpeg")
    args=parser.parse_args()
    args.directory.mkdir(parents=True,exist_ok=True)
    for reverse,name in [(False,"near"),(True,"far")]:
        path=args.directory/(name+".mp4")
        cmd=[args.ffmpeg,"-v","error","-n","-f","rawvideo","-pixel_format","rgb24","-s","640x360","-framerate","24","-i","pipe:0","-an","-c:v","libx264","-pix_fmt","yuv420p","-movflags","+faststart",str(path)]
        with subprocess.Popen(cmd,stdin=subprocess.PIPE) as proc:
            for i in range(144):
                proc.stdin.write(frame(i/24,reverse).tobytes())
            proc.stdin.close()
            if proc.wait():
                raise RuntimeError("Fixture encoding failed")
if __name__=="__main__":
    main()
