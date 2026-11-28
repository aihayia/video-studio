"""Format plain-text caption cues as WebVTT."""

from html import escape


def timestamp(seconds):
    hours, remainder = divmod(round(seconds * 1000), 3_600_000)
    minutes, remainder = divmod(remainder, 60_000)
    whole, milliseconds = divmod(remainder, 1000)
    return f'{hours:02}:{minutes:02}:{whole:02}.{milliseconds:03}'


def vtt_text(cues):
    blocks = []
    for cue in cues:
        content = '\n'.join(escape(line, quote=False) if line.strip() else '\u00a0'
                            for line in cue['text'].splitlines())
        blocks.append(f"{timestamp(cue['start'])} --> {timestamp(cue['end'])}\n{content}")
    return 'WEBVTT\n\n' + '\n\n'.join(blocks) + '\n'
