# 배경 음악 견본: 세 분위기 × (첫 화면, 전투). 같은 동기(5-1-2-3도: 승리 뿔피리의 솔-도에서 온 것)를 조와 박자를 바꿔 쓴다.
# 게임에는 아직 넣지 않았다 (만든 사람이 듣고 고른 뒤에 넣는다, 2026-12-26).
# 준비: apt-get install fluidsynth fluid-soundfont-gm (Fluid R3 음색, MIT 라이선스) · ffmpeg
# 사용: 빈 폴더에서 python3 <이 파일> [a-home b-battle ...] → out/*.mid · *.wav · *.mp3
import os, random, struct, subprocess, sys
os.makedirs('out', exist_ok=True)
SF='/usr/share/sounds/sf2/FluidR3_GM.sf2'
N={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def P(s):
    if isinstance(s,int): return s
    k=N[s[0]]; i=1
    while s[i] in '#b': k+= 1 if s[i]=='#' else -1; i+=1
    return 12*(int(s[i:])+1)+k
class Song:
    def __init__(s,name,bpm,seed=1): s.name,s.bpm,s.ev,s.ch,s.r,s.end=name,bpm,[],0,random.Random(seed),0
    def inst(s,prog,vol=90,pan=64,rev=60):
        c=s.ch; s.ch+=1
        if s.ch==9: s.ch=10
        s.ev+=[(0,0,bytes([0xC0|c,prog])),(0,0,bytes([0xB0|c,7,vol])),(0,0,bytes([0xB0|c,10,pan])),(0,0,bytes([0xB0|c,91,rev]))]
        return c
    def drum(s,vol=80,rev=50): s.ev+=[(0,0,bytes([0xB9,7,vol])),(0,0,bytes([0xB9,91,rev]))]; return 9
    def n(s,c,b,d,p,v,loose=1.0):
        # 사람 손처럼 아주 조금씩 어긋나게
        t=max(0,b+s.r.gauss(0,0.006)*loose*s.bpm/60); v=max(1,min(127,int(v+s.r.gauss(0,3))))
        p=P(p); s.ev+=[(t,2,bytes([0x90|c,p,v])),(t+d,1,bytes([0x80|c,p,0]))]; s.end=max(s.end,b+d)
    def line(s,c,b,seq,v,leg=0.96):
        for p,d,*k in seq:
            if p: s.n(c,b,d*leg,p,v+(k[0] if k else 0))
            b+=d
        return b
    def swell(s,c,b0,b1,a,z,steps=24):
        for i in range(steps+1): s.ev.append((b0+(b1-b0)*i/steps,0,bytes([0xB0|c,11,int(a+(z-a)*i/steps)])))
    def write(s):
        q=480; out=b'\x00\xff\x51\x03'+struct.pack('>I',int(6e7/s.bpm))[1:]; last=0
        def vl(x):
            r=[x&127]; x>>=7
            while x: r.append((x&127)|128); x>>=7
            return bytes(reversed(r))
        for t,o,m in sorted(s.ev,key=lambda e:(round(e[0]*q),e[1])):
            k=round(t*q); out+=vl(k-last)+m; last=k
        out+=vl(q*4)+b'\xff\x2f\x00'
        open(f'out/{s.name}.mid','wb').write(b'MThd'+struct.pack('>IHHH',6,0,1,q)+b'MTrk'+struct.pack('>I',len(out))+out)
CH={'Dm':'D F A','C':'C E G','Am':'A C E','F':'F A C','G':'G B D','A':'A C# E','Bb':'Bb D F','Em':'E G B','D':'D F# A','B':'B D# F#','Cm':'C Eb G','Ab':'Ab C Eb','Eb':'Eb G Bb','Fm':'F Ab C','Gm':'G Bb D'}
def near(ch,lo):
    # 화음의 음을 lo 위에서부터 차례로
    pcs=[P(x+'0')%12 for x in CH[ch].split()]; r=[p for p in range(lo,lo+40) if p%12 in pcs]; return r
def root(ch,lo): r=P(CH[ch].split()[0]+'0')%12; return next(p for p in range(lo,lo+12) if p%12==r)

# ── 가. 등불 아래 공방: 기타와 리코더, 옛 노래처럼 ──
TUNE=[('A4',1),('D5',1),('F5',1), ('E5',1.5),('D5',.5),('C5',1), ('D5',2),('A4',1), ('C5',1.5),('B4',.5),('A4',1),
      ('A4',1),('C5',1),('F5',1), ('G5',1.5,3),('F5',.5),('E5',1), ('D5',1),('B4',1),('D5',1), ('C#5',1),('E5',2),
      ('A5',1.5,5),('G5',.5),('F5',1), ('G5',1.5,3),('F5',.5),('E5',1), ('F5',1.5),('E5',.5),('C5',1), ('D5',2),('B4',1),
      ('D5',1),('F5',1.5,3),('D5',.5), ('E5',1.5),('D5',.5),('C5',1), ('D5',3), (None,3)]
PROG='Dm C Dm Am F C G A Dm C F G Bb C Dm Dm'.split()
def a_home():
    s=Song('a-home',88,3); g=s.inst(24,92,50,70); r=s.inst(74,82,74,90); c=s.inst(42,58,84,80); h=s.inst(46,54,38,90)
    for i,ch in enumerate(PROG):
        b=i*3; lo=root(ch,40); t=near(ch,lo)
        up=[x for x in t if x>=lo+7]
        pat=[lo,up[0],up[1],up[2],up[1],up[0]]
        if i==15: s.n(g,b,3,lo,60); [s.n(g,b+.07*k,3,p,52) for k,p in enumerate(up[:4],1)]
        else:
            for k,p in enumerate(pat): s.n(g,b+k*.5,1.2 if k else 2.6,p,[70,50,55,60,52,48][k])
        s.n(c,b,2.95,root(ch,36 if root(ch,36)>=36 else 48),50)
        if i>=8:
            for k,p in enumerate(near(ch,60)[:3]): s.n(h,b+1+k*.5,1.5,p+12*(k==2 and 0),40)
    s.line(r,0,TUNE,66); s.end=48; s.write(); return s
def a_battle():
    s=Song('a-battle',182,4); g=s.inst(24,92,46,50); f=s.inst(110,92,78,60); r=s.inst(74,90,70,70); b_=s.inst(32,88,64,30); c=s.inst(42,62,86,60); k=s.inst(116,70,64,50); d=s.drum(58)
    for rep in range(2):
        for i,ch in enumerate(PROG):
            b=(rep*16+i)*3; lo=root(ch,40); up=[x for x in near(ch,lo+7)]
            s.n(g,b,.9,lo,74)
            for o,v in((1,56),(1.5,44),(2,60),(2.5,46)): [s.n(g,b+o+.02*j,.45,p,v-3*j) for j,p in enumerate(up[1:4])]
            s.n(b_,b,1.7,root(ch,28),78); s.n(b_,b+2,.9,root(ch,28)+(7 if ch!='B' else 0),60)
            s.n(k,b,1,45,64 if i%2==0 else 50)
            if i%4==3: s.n(k,b+2,1,50,46); s.n(k,b+2.5,1,50,52)
            for o,v in((0,46),(1,30),(1.5,24),(2,38)): s.n(d,b+o,.3,54,v)
            s.n(d,b+1,.3,77,34); s.n(d,b+2,.3,76,42)
            if rep: s.n(c,b,2.9,near(ch,48)[0],54)
    s.line(r,0,TUNE[:22],72); s.line(f,24,TUNE[22:],70); s.line(f,48,TUNE,74)
    # 둘째 바퀴: 리코더가 세 음 아래에서 받친다
    low=[]
    for i,(p,d_,*_) in enumerate(TUNE): low.append((p,d_))
    b=48
    for p,d_ in low:
        if p:
            ch=PROG[int((b-48)//3)]; q=[x for x in near(ch,55) if x<=P(p)-3]
            if d_>=1: s.n(r,b,d_*.95,q[-1],58)
        b+=d_
    s.n(g,96,3,'D3',76); s.n(b_,96,3,'D2',80); s.n(k,96,2,45,72); [s.n(g,96+.03*j,3,p,60) for j,p in enumerate(('A3','D4','F4'))]; s.n(f,96,2,'D5',70)
    s.write(); return s

# ── 나. 유리와 정수: 첼레스타와 유리 울림, 연금술 ──
def b_home():
    s=Song('b-home',72,5); pad=s.inst(92,46,64,100); w=s.inst(89,60,64,80); h=s.inst(46,74,44,100); ce=s.inst(8,96,78,110); v=s.inst(11,58,54,100)
    bars=[('C',['E4','B4','F#5']),('Em',['G4','B4','F#5']),('Am',['G4','C5','E5']),('D',['F#4','A4','E5']),('C',['E4','B4','D5']),('Em',['G4','B4','D5']),('F',['E4','A4','C5']),('G',['D4','G4','C5'])]
    arp=[['C3','G3','D4','E4','B4','E5','B4','G4'],['E3','B3','D4','G4','B4','F#5','B4','G4'],['A2','E3','C4','E4','G4','C5','G4','E4'],['F#2','D3','A3','E4','F#4','A4','F#4','D4'],
         ['C3','G3','D4','E4','G4','D5','G4','E4'],['E3','B3','D4','G4','D5','F#5','D5','B4'],['F2','C3','A3','E4','G4','C5','G4','E4'],['G2','D3','A3','C4','D4','G4','C5','D5']]
    for i,(ch,vo) in enumerate(bars):
        b=i*4; s.n(w,b,3.98,{'D':'F#2','F':'F2','G':'G2','A':'A2'}.get(ch[0],ch[0]+'2') if ch!='Am' else 'A2',62)
        [s.n(pad,b,4.0,p,50) for p in vo]
        for k,p in enumerate(arp[i]): s.n(h,b+k*.5,2.0,p,[62,46,48,52,54,60,46,42][k])
    s.line(ce,0,[(None,1),('G5',.5),('B5',.5),('D6',.5),('E6',1.5,4), (None,2),('B5',.5),('D6',.5),('F#6',1,2), ('E6',2),('C6',1),('B5',1), ('A5',3),(None,1),
                 (None,1),('G5',.5),('B5',.5),('D6',.5),('E6',1.5,4), ('F#6',1,4),('G6',1),('D6',2), ('C6',1),('E6',1),('A5',2), ('G5',4)],58)
    s.line(v,0,[(None,15),('E5',.5),('F#5',.5),(None,14),('D5',.5),('C5',.5)],46); s.n(v,32,4,'E5',40); s.n(h,32,4,'C3',54); s.n(pad,32,3.5,'E4',46); s.n(pad,32,3.5,'B4',44); s.n(w,32,3.5,'C2',56); s.n(ce,32.5,3,'G6',42)
    s.write(); return s
def b_battle():
    s=Song('b-battle',116,6); m=s.inst(12,82,44,70); pz=s.inst(45,86,70,70); ce=s.inst(8,120,82,100); tr=s.inst(44,54,64,90); w=s.inst(89,54,64,70); v=s.inst(11,112,54,90); t=s.inst(116,72,64,70); d=s.drum(50,70)
    pr='Em Em C C Am Am B B Em Em C D G D C B'.split()
    for i,ch in enumerate(pr):
        b=i*4; t1=near(ch,52); a=[t1[0],t1[2],t1[1],t1[3],t1[2],t1[1],t1[4 if i%4==3 else 3],t1[2]]
        for k,p in enumerate(a): s.n(m,b+k*.5,.45,p,[74,50,54,68,50,54,66,52][k],.6)
        for o,v_ in((0,76),(1.5,64),(3,68)): s.n(pz,b+o,.5,root(ch,36),v_); s.n(pz,b+o,.5,root(ch,48),v_-14)
        s.n(w,b,3.95,root(ch,36),58)
        s.n(t,b,1,43,60); s.n(t,b+1.5,1,48,40); s.n(t,b+3,1,48,46)
        if i>=8: s.n(t,b+2.5,1,50,34); s.n(t,b+3.5,1,50,38)
        for k in range(8): s.n(d,b+k*.5,.2,70,(30 if k%2 else 20)+(6 if i>=8 else 0))
        if i>=4:
            [s.n(tr,b,3.98,p,48 if i<8 else 56) for p in near(ch,59)[:3]]
    s.swell(tr,16,32,60,110); s.swell(tr,32,64,80,120)
    s.line(v,0,[('B4',1),('E5',1),('F#5',.5),('G5',1.5,3), ('F#5',1),('E5',1),('B4',2), ('C5',1),('E5',1),('G5',2), ('F#5',1.5),('E5',.5),('D5',1),('E5',1), ('C5',1),('E5',1),('A5',2,3), ('G5',1),('E5',1),('C5',2), ('B4',1.5),('D#5',.5),('F#5',2), ('D#5',4)],62)
    s.line(ce,32,[('B5',1),('E6',1),('F#6',.5),('G6',1.5,3), ('F#6',1),('E6',1),('B5',2), ('C6',1),('E6',1),('G6',2), ('F#6',1.5),('E6',.5),('D6',2), ('B5',1),('D6',1),('G6',2,4), ('F#6',1),('D6',1),('A5',2), ('G5',1),('C6',1),('E6',2), ('D#6',2),('B5',2)],64)
    s.line(v,32,[('G4',2),('B4',2),('B4',2),('G4',2),('E4',2),('G4',2),('A4',2),('F#4',2),('D5',4),('A4',4),('G4',4),('F#4',4)],52)
    s.n(pz,64,1,'E2',84); s.n(pz,64,1,'E3',70); s.n(m,64,1,'E3',80); s.n(m,64,1,'B3',64); s.n(ce,64,3,'E6',62); s.n(t,64,2,43,70); s.n(w,64,2.5,'E2',58)
    s.write(); return s

# ── 다. 강철과 대지: 낮은 현과 뿔피리, 북 ──
def c_home():
    s=Song('c-home',66,7); st=s.inst(49,70,58,90); lo=s.inst(42,66,80,80); ho=s.inst(60,84,50,100); co=s.inst(52,42,64,110); ti=s.inst(47,66,70,90); ha=s.inst(46,52,40,90)
    pr='Cm Ab Eb Bb Fm Cm Ab Bb'.split()
    v=[['G3','C4','Eb4'],['Ab3','C4','Eb4'],['G3','Bb3','Eb4'],['F3','Bb3','D4'],['F3','Ab3','C4'],['G3','C4','Eb4'],['Ab3','C4','Eb4'],['F3','Bb3','D4']]
    for i,ch in enumerate(pr):
        b=i*4; [s.n(st,b,4.05,p,58) for p in v[i]]; r=root(ch,36); s.n(lo,b,4.0,r,60)
        if i>=4: [s.n(co,b,4.0,P(p)+12,48) for p in v[i][1:]]
        for k,p in enumerate(near(ch,48)[:4]): s.n(ha,b+k*.5+(0 if i%2 else 2),2,p+12,40)
        if i%2==0: s.n(ti,b,2,'C2' if ch=='Cm' else root(ch,41),46)
    s.swell(st,0,16,80,115); s.swell(st,16,32,100,120)
    for k in range(12): s.n(ti,30+k/6,.3,'G2',26+k*2,.3)
    s.line(ho,0,[('G3',1),('C4',2,3),('D4',1), ('Eb4',3,4),('C4',1), ('Bb3',1),('Eb4',2,4),('F4',1), ('D4',4), ('C4',1),('F4',2,5),('Ab4',1), ('G4',2,4),('Eb4',1),('C4',1), ('C4',2),('Eb4',2), ('D4',1.5),('C4',.5),('D4',2)],66,1.0)
    # 끝은 장조로: 솔-도
    [s.n(st,32,4.5,p,58) for p in ('G3','C4','E4')]; s.n(lo,32,4.5,'C2',60); s.n(ho,32,4,'C4',66); s.n(ho,32,4,'G3',56); s.n(ti,32,2,'C2',54); [s.n(co,32,4.2,p,44) for p in ('E5','G5')]
    s.write(); return s
def c_battle():
    s=Song('c-battle',126,8); ce=s.inst(48,82,74,50); vi=s.inst(48,64,48,60); pz=s.inst(45,60,64,50); ho=s.inst(60,88,46,80); tk=s.inst(116,88,64,60); ti=s.inst(47,80,74,70); st=s.inst(49,56,56,80); tb=s.inst(57,56,84,70); d=s.drum(52,70)
    pr='Cm Cm Ab Ab Fm Fm G G Cm Eb Ab Bb Fm Cm G G'.split()
    for i,ch in enumerate(pr):
        b=i*4; r=root(ch,36); q=[x for x in near(ch,r)]
        pat=[q[0],q[0],q[2],q[0],q[1],q[0],q[2],q[1]] if ch!='G' else [q[0],q[0],q[2],q[0],q[1],q[0],q[2],q[1]]
        for k,p in enumerate(pat):
            s.n(ce,b+k*.5,.26,p+12,[88,58,66,58,80,58,68,60][k],.5); 
            if i>=8: s.n(vi,b+k*.5,.24,p+24,[70,46,54,46,64,46,54,48][k],.5); s.n(vi,b+k*.5+.25,.2,q[0]+24,40,.5)
        s.n(pz,b,.8,r,80); s.n(pz,b+2,.8,r,66)
        for o,v in((0,86),(1.5,56),(2,70),(3,58),(3.5,62)): s.n(tk,b+o,1,41 if o in(0,2) else 45,v+(8 if i>=8 else 0),.6)
        if i%2==0: s.n(ti,b,1,root(ch,36) if root(ch,36)>=36 else 36,62)
        if i%4==3: [s.n(tk,b+2+k*.25,.4,50,48+k*5,.4) for k in range(8)]
        s.n(d,b+1,.3,42,34); s.n(d,b+3,.3,42,38)
        [s.n(st,b,4,p,50 if i<8 else 60) for p in near(ch,60)[:3]]
        if i>=8: [s.n(tb,b+o,.6,p,54) for o in (0,2.5) for p in (q[0]+12,q[2]+12)]
    s.line(ho,0,[('G3',1),('C4',2,4),('D4',1), ('Eb4',3,5),('D4',.5),('C4',.5), ('C4',1),('Eb4',2,4),('F4',1), ('Eb4',4), ('C4',1),('F4',2,6),('G4',1), ('Ab4',2,6),('G4',1),('F4',1), ('D4',1),('G4',3,6), ('B3',4),
                 ('G4',1,6),('C5',2,10),('D5',1,6), ('Eb5',3,10),('D5',.5),('Bb4',.5), ('C5',1),('Eb5',2,9),('C5',1), ('D5',2,6),('Bb4',2), ('Ab4',1),('C5',2,7),('Ab4',1), ('G4',3,5),('Eb4',1), ('F4',1),('G4',1),('B4',2,7), ('D5',4,6)],78,.98)
    [s.n(st,64,3,p,62) for p in ('G3','C4','Eb4')]; s.n(ho,64,3,'C5',86); s.n(ho,64,3,'G4',74); s.n(ce,64,.5,'C3',92); s.n(ce,64,.5,'C2',92); s.n(tk,64,2,41,100); s.n(ti,64,2,'C2',74); s.n(tb,64,2,'C3',64)
    s.write(); return s
def render(s):
    raw=f'out/{s.name}.wav'
    subprocess.run(['fluidsynth','-ni','-q','-g','0.5','-r','44100','-o','synth.reverb.room-size=0.75','-o','synth.reverb.level=0.55','-o','synth.reverb.damp=0.35','-o','synth.reverb.width=0.8','-o','synth.chorus.active=0','-T','wav','-F',raw,SF,f'out/{s.name}.mid'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    L=s.end*60/s.bpm; T=L+2.6
    subprocess.run(['ffmpeg','-v','error','-y','-i',raw,'-af',f'atrim=0:{T:.2f},highpass=f=32,afade=t=out:st={L+.2:.2f}:d=2.4,loudnorm=I=-19:TP=-2:LRA=11:linear=true','-ar','44100','-c:a','libmp3lame','-b:a','160k',f'out/{s.name}.mp3'],check=True)
    print(s.name,round(T,1),'초')
if __name__=='__main__':
    want=sys.argv[1:]
    for f in (a_home,a_battle,b_home,b_battle,c_home,c_battle):
        if not want or f.__name__.replace('_','-') in want: render(f())
