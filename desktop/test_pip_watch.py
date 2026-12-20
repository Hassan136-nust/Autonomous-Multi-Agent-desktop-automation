from threading import Event
import pytest
from pip_watch import Watch

RULE = dict(folder=".", extension=".pdf", words=["invoice"], count=2,
            rule=["copy","Archive","",""])


def test_copy_only_stable_new_files(tmp_path):
    stop = Event()
    target = tmp_path / "Archive"
    target.mkdir()
    (tmp_path/"invoice-old.pdf").write_bytes(b"old")
    watch = Watch(tmp_path, RULE)
    for name in ("invoice-one.pdf","other.pdf","invoice-token.pdf","invoice-two.pdf"):
        (tmp_path/name).write_bytes(b"new")
    (target/"invoice-two.pdf").write_bytes(b"keep")
    assert not list(watch.tick(stop))
    source = tmp_path/"invoice-one.pdf"
    source.write_bytes(b"final")
    assert len(list(watch.tick(stop))) == 1
    assert not (target/source.name).exists()
    assert len(list(watch.tick(stop))) == 1
    assert source.read_bytes() == (target/source.name).read_bytes() == b"final"
    assert (target/"invoice-two.pdf").read_bytes() == b"keep"
    assert len(list(target.iterdir())) == 2
    assert not list(watch.tick(stop))


@pytest.mark.parametrize("rule", [["move","Archive","",""],["copy","../outside","",""],["copy",".","",""]])
def test_reject_unsafe_policy(tmp_path, rule):
    with pytest.raises(ValueError):
        Watch(tmp_path, dict(RULE, rule=rule))


@pytest.mark.parametrize("action,folder,prefix,suffix", [
    ("move","Archive","",""), ("rename",".","paid-",""), ("rename",".","","_done")
])
def test_auto_move_and_rename(tmp_path, action, folder, prefix, suffix):
    (tmp_path/"Archive").mkdir()
    watch = Watch(tmp_path, dict(RULE,rule=[action,folder,prefix,suffix]))
    stop = Event()
    src = tmp_path/"invoice-Mar.pdf"
    dest = tmp_path/folder/(prefix+src.stem+suffix+src.suffix)
    src.write_bytes(b"March")
    assert not list(watch.tick(stop))
    assert len(list(watch.tick(stop))) == 1
    assert dest.read_bytes() == b"March" and not src.exists()
    assert not list(watch.tick(stop)) and not list(watch.tick(stop))
    src.write_bytes(b"New March")
    assert not list(watch.tick(stop))
    assert "Already exists" in next(watch.tick(stop))
    assert src.read_bytes() == b"New March" and dest.read_bytes() == b"March"
