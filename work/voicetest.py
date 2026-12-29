from pathlib import Path
import sys,wave,time
sys.path.insert(0,'work/speech-env')
import onnxruntime as ort
from piper import PiperVoice, SynthesisConfig
def load(model):
 m='work/ru_RU-'+model+'-medium.onnx'
 from piper.config import PiperConfig
 import json
 opt=ort.SessionOptions()
 opt.intra_op_num_threads=3
 opt.inter_op_num_threads=1
 return PiperVoice(session=ort.InferenceSession(m, sess_options=opt,providers=['CPUExecutionProvider']),config=PiperConfig.from_dict(json.loads(Path(m+'.json').read_text(encoding='utf-8'))))
if __name__=='__main__':
 for n in ['dmitri','irina']:
  v=load(n)
  with wave.open('work/sample-'+n+'.wav','wb') as f:
   t=time.monotonic()
   v.synthesize_wav('Добрый вечер, Зерде! Я Мандарин. В списках меня нет, а салат на меня уже посчитали.',f,syn_config=SynthesisConfig(length_scale=1.03))
   print(n,f.getnframes()/22050,time.monotonic()-t)
