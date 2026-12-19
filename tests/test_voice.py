import pytest

from voice import MAX_BYTES, RATE, recognize


@pytest.mark.parametrize('size', [0, RATE-2, RATE+1, MAX_BYTES+2])
def test_bad_audio_size(size):
    with pytest.raises(ValueError):
        recognize(bytes(size))


def test_silence():
    with pytest.raises(ValueError, match="Kein Mikrofonsignal"):
        recognize(bytes(RATE*2))
