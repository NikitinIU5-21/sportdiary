import io
import os
import unittest
from unittest.mock import patch
import restore_mysql_stream as restore


class RunnerRestoreTests(unittest.TestCase):
    def test_imports_stdin_without_materializing_dump(self):
        calls = []
        def fake_run(command, **kwargs):
            calls.append((command, kwargs))
            if "--execute=SELECT COUNT(*)" in " ".join(command):
                return type("Result", (), {"stdout": b"42\n"})()
            return type("Result", (), {"stdout": b""})()
        source = io.BytesIO(b"private sql bytes")
        with patch.dict(os.environ, {"RESTORE_MYSQL_ROOT_PASSWORD":"fixture-secret"}), \
             patch.object(restore.subprocess, "run", side_effect=fake_run), \
             patch("sys.stdin") as stdin, patch("sys.argv", ["restore_mysql_stream.py","abcdef123456","app_db"]):
            stdin.buffer = source
            with patch("builtins.print") as output:
                restore.main()
        self.assertEqual(len(calls), 2)
        self.assertIs(calls[0][1]["stdin"], source)
        self.assertEqual(calls[0][1]["check"], True)
        self.assertNotIn("fixture-secret", repr(calls[0][0]))
        self.assertEqual(output.call_args_list[0].args[0], "RUNNER_DATABASE_RESTORE_VERIFIED")
        self.assertEqual(output.call_args_list[1].args[0], "RESTORED_DATABASE_TABLES=42")

    def test_rejects_bad_container_and_database(self):
        with patch("sys.argv", ["restore_mysql_stream.py","../../bad","app_db"]):
            with self.assertRaisesRegex(RuntimeError, "container identifier"):
                restore.main()
        with patch("sys.argv", ["restore_mysql_stream.py","abcdef123456","bad;DROP"]):
            with self.assertRaisesRegex(RuntimeError, "database identifier"):
                restore.main()

    def test_missing_tables_blocks_success(self):
        def fake_run(command, **kwargs):
            return type("Result", (), {"stdout": b"0\n"})()
        with patch.dict(os.environ, {"RESTORE_MYSQL_ROOT_PASSWORD":"fixture-secret"}), \
             patch.object(restore.subprocess, "run", side_effect=fake_run), \
             patch("sys.stdin") as stdin, patch("sys.argv", ["restore_mysql_stream.py","abcdef123456","app_db"]):
            stdin.buffer = io.BytesIO(b"sql")
            with self.assertRaisesRegex(RuntimeError, "no base tables"):
                restore.main()


if __name__ == "__main__":
    unittest.main()
