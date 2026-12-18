"""Render the audition bank from Karoryfer Black And Green Guitars (CC0).
Usage: python3 render.py /path/to/di
Input files use the guitar name as prefix, e.g. black-twang_e3_f_rr1.wav.
"""
import sys, subprocess, wave
from pathlib import Path
import numpy as np

root = Path(__file__).parent
rate = 44100
sr = rate * 2
def eq(x, curve):
    # Minimum-phase filters avoid pre-ringing on the pick transient.
    n = 1 << (len(x)+8192).bit_length()
    freq = np.fft.rfftfreq(n,1/sr)
    db = np.interp(np.log2(freq+1),np.log2(np.array(list(curve))+1),list(curve.values()))
    cep = np.fft.irfft(db*np.log(10)/20)
    cep[1:n//2] *= 2
    cep[n//2+1:] = 0
    return np.fft.irfft(np.fft.rfft(x,n)*np.exp(np.fft.rfft(cep)))[:len(x)]

def take(guitar, rr, mute):
    file = Path(sys.argv[1]) / (guitar+'-'+('staccato_e3_' if mute else 'twang_e3_f_')+f'rr{rr}.wav')
    data = subprocess.check_output(['ffmpeg','-v','error','-i',str(file),'-ar',str(rate),'-f','f32le','-'])
    raw = np.frombuffer(data,dtype='<f').astype(float)
    raw /= np.max(abs(raw))
    start = max(0,np.flatnonzero(abs(raw)>.045)[0]-30)
    raw = raw[start:]
    t = np.arange(int(sr*(.29 if mute else 1.55)))/sr
    # Preserve the original pick noise while lowering the vibrating string to F#1.
    idx = np.arange(len(raw))
    pick = np.interp(t*rate,idx,raw,right=0)
    ratio = 46.249/(83.65 if mute else 82.9)
    string = np.interp(t*rate*ratio,idx,raw,right=0)
    signal = string + .74*eq(pick,{0:-70,700:-18,1800:0,5500:2,9500:-30})*np.exp(-t/.016)
    if mute:
        dark = eq(signal,{0:1,150:1,460:-1,1200:-12,3400:-24,8000:-48})
        signal = dark+(signal-dark)*np.exp(-t/.032)
        signal *= np.exp(-t/.055)
    # Tight boost, asymmetric preamp, interstage bass cut and power stage.
    x = eq(signal,{0:-90,28:-20,48:-12,85:-7,210:-4,460:0,1100:4,2200:6,4600:2,9000:-28})
    x = np.tanh(5.3*x+.09)-np.tanh(.09)
    x = eq(x,{0:-90,40:-15,90:-6,260:-1,580:0,1700:3,3500:1,9000:-18})
    x = np.tanh(3.8*x)
    # Two slightly different close-mic cabinet curves.
    x = eq(x,{0:-95,32:-24,46:-9,69:-3,97:4,131:1,184:-1,260:-4,346:-1,
        440:-5,600:-2,780:-4,1030:0,1370:-3,1660:1,1950:-2,2300:1,2630:-3,
        3020:2 if guitar=='black' else -2,3410:-3,3870:0 if guitar=='green' else -4,
        4320:-6,4900:-11,5800:-16,7000:-27,9300:-52,15000:-95,22000:-110})
    x *= np.minimum(1,t/.00045)*np.minimum(1,(t[-1]-t)/.035)
    if mute: x *= np.exp(-np.maximum(0,t-.048)/.051)
    x /= np.std(x[:int(.075*sr)])
    return x[::2]

for mute in [True,False]:
    for rr in range(1,5):
        a,b = [take(g,rr,mute) for g in ['black','green']]
        y = np.stack([a+.14*b,b+.14*a],axis=1)
        y = .77*np.tanh(y*(.28 if mute else .30))
        with wave.open(str(root/(('mute' if mute else 'open')+str(rr)+'.wav')),'wb') as out:
            out.setparams((2,2,rate,0,'NONE','NONE'))
            out.writeframes((y*32767).astype('<i2').tobytes())
