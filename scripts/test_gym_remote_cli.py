"""Exercise the actual remote gym CLI bundle on the isolated MySQL CI service."""
import base64
import pathlib
import tempfile
import reg_remote as remote

ROOT = pathlib.Path(__file__).resolve().parents[1]
private = ROOT / remote.ROOTS[1]
with tempfile.TemporaryDirectory(prefix="gym-cli-fixture-") as tmp:
    home = pathlib.Path(tmp)
    live = home / remote.ROOTS[1]
    live.mkdir(parents=True)
    (home / remote.ROOTS[0]).mkdir(parents=True)
    for name in ("storage.php", "validation.php"):
        (live / name).write_bytes((private / name).read_bytes())
    # These are synthetic service credentials, never production configuration.
    (live / "config.php").write_text(
        "<?php return ['db_host'=>'127.0.0.1','db_port'=>3306,"
        "'db_name'=>'lift_fixture','db_user'=>'lift_fixture',"
        "'db_password'=>'fixture-only-password'];\n", encoding="utf-8")
    store = remote.private_root(home)
    blobs = {remote.ROOTS[1] + "/" + name: (private / name).read_bytes()
             for name in remote.GYM_INSTALL_FILES}
    remote.run_gym_migration(home, store, blobs, False)
    remote.run_gym_migration(home, store, blobs, True)
    remote.run_gym_migration(home, store, blobs, False)
    assert not list(store.glob(".gym-install-*")), "Temporary bundle was not cleaned"
    assert not (live / "gym.php").exists(), "CLI preview/apply touched the installed files"
print("GYM_REMOTE_CLI_BUNDLE_OK")
