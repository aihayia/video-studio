import subprocess as process


def render(arguments):
    # ruleid: python-subprocess-shell
    process.run(arguments, shell=True, check=True)

    # ok: python-subprocess-shell
    process.run(["ffmpeg", *arguments], check=True)

    # ok: python-subprocess-shell
    process.run(["ffmpeg", *arguments], shell=False)
