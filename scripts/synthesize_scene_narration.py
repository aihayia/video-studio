"""Synthesize approved scene text with a local Vietnamese voice model."""

import argparse
import os
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engine', choices=('vieneu', 'zerotts'))
    parser.add_argument('voice')
    parser.add_argument('input', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    text = args.input.read_text(encoding='utf-8')
    if args.engine == 'vieneu':
        from vieneu import Vieneu

        engine = Vieneu(mode='v3turbo', backend='onnx', precision='fp32')
        engine.save(engine.infer(text, voice=args.voice), str(args.output))
    else:
        from zerotts import ZeroTTS

        engine = ZeroTTS.from_pretrained(os.environ.get('VIDEO_STUDIO_ZEROTTS_MODEL', 'zeroweight-ai/ZeroTTS'))
        engine.save_audio(engine.synthesize(text, voice=args.voice), str(args.output))


if __name__ == '__main__':
    main()
