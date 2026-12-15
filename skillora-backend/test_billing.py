import asyncio
import hashlib
import hmac
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException

import main


class BillingTests(unittest.TestCase):
    def setUp(self):
        self.original_db_path = main.DB_PATH
        self.original_database_url = main.DATABASE_URL
        self.original_admin_url = main.DATABASE_ADMIN_URL
        self.temp_dir = tempfile.TemporaryDirectory()
        main.DB_PATH = Path(self.temp_dir.name) / "billing-test.db"
        main.DATABASE_URL = None
        main.DATABASE_ADMIN_URL = None
        main.init_database()
        self.user_id = "candidate_test_user"
        with main.get_db() as db:
            db.execute(
                "INSERT INTO account_roles (user_id, role) VALUES (?, ?)",
                (self.user_id, "candidate"),
            )

    def tearDown(self):
        main.DB_PATH = self.original_db_path
        main.DATABASE_URL = self.original_database_url
        main.DATABASE_ADMIN_URL = self.original_admin_url
        self.temp_dir.cleanup()

    def add_pending_payment(self, credits=3):
        reference = f"skillora_test_{credits}"
        with main.get_db() as db:
            db.execute(
                """INSERT INTO payment_transactions
                   (reference, user_id, account_role, tier_id, amount_kobo, credits)
                   VALUES (?, ?, 'candidate', 'cand-tier-1', 150000, ?)""",
                (reference, self.user_id, credits),
            )
        return reference

    def charge(self, reference, amount=150000):
        return {
            "id": 12345,
            "reference": reference,
            "status": "success",
            "currency": "NGN",
            "amount": amount,
            "metadata": {
                "payment_reference": reference,
                "user_id": self.user_id,
                "account_role": "candidate",
                "tier_id": "cand-tier-1",
            },
        }

    def test_initialization_uses_server_package_amount(self):
        with patch.dict(
            os.environ,
            {
                "PAYSTACK_SECRET_KEY": "test-secret",
                "PAYSTACK_CALLBACK_URL": "http://localhost:5173/payment/return",
                "PAYMENTS_ENABLED": "true",
            },
        ), patch(
            "main.paystack_request",
            return_value={"authorization_url": "https://checkout.paystack.com/test"},
        ) as paystack_request:
            result = main.initialize_payment(
                main.PaymentInitializeRequest(
                    tier_id="cand-tier-1",
                    email="candidate@example.com",
                ),
                {"sub": self.user_id},
            )

        self.assertTrue(result["reference"].startswith("skillora_"))
        self.assertEqual(
            paystack_request.call_args.args[1]["amount"],
            150000,
        )
        with main.get_db() as db:
            payment = db.execute(
                "SELECT status, amount_kobo, credits FROM payment_transactions WHERE reference = ?",
                (result["reference"],),
            ).fetchone()
        self.assertEqual(payment["status"], "pending")
        self.assertEqual(payment["amount_kobo"], 150000)
        self.assertEqual(payment["credits"], 3)

    def test_successful_payment_is_granted_once(self):
        reference = self.add_pending_payment()
        with main.get_db() as db:
            payment = dict(db.execute(
                "SELECT * FROM payment_transactions WHERE reference = ?",
                (reference,),
            ).fetchone())
            self.assertEqual(main.fulfill_payment(db, payment, self.charge(reference)), 3)

        with main.get_db() as db:
            payment = dict(db.execute(
                "SELECT * FROM payment_transactions WHERE reference = ?",
                (reference,),
            ).fetchone())
            self.assertEqual(main.fulfill_payment(db, payment, self.charge(reference)), 3)
            ledger_count = db.execute(
                "SELECT COUNT(*) AS count FROM credit_ledger WHERE user_id = ?",
                (self.user_id,),
            ).fetchone()["count"]

        self.assertEqual(ledger_count, 1)

    def test_amount_mismatch_does_not_grant_credits(self):
        reference = self.add_pending_payment()
        with self.assertRaises(HTTPException):
            with main.get_db() as db:
                payment = dict(db.execute(
                    "SELECT * FROM payment_transactions WHERE reference = ?",
                    (reference,),
                ).fetchone())
                main.fulfill_payment(db, payment, self.charge(reference, amount=1))

        with main.get_db() as db:
            self.assertEqual(main.account_credit_balance(db, self.user_id), 0)
            payment = db.execute(
                "SELECT status FROM payment_transactions WHERE reference = ?",
                (reference,),
            ).fetchone()
        self.assertEqual(payment["status"], "pending")

    def test_credit_debits_are_idempotent_and_cannot_overdraw(self):
        reference = self.add_pending_payment()
        with main.get_db() as db:
            payment = dict(db.execute(
                "SELECT * FROM payment_transactions WHERE reference = ?",
                (reference,),
            ).fetchone())
            main.fulfill_payment(db, payment, self.charge(reference))

        entry_id = f"challenge:{self.user_id}:challenge-1"
        with main.get_db() as db:
            self.assertEqual(
                main.debit_account_credits(
                    db, self.user_id, 2, entry_id, "challenge_unlock", "challenge-1"
                ),
                1,
            )
        with main.get_db() as db:
            self.assertEqual(
                main.debit_account_credits(
                    db, self.user_id, 2, entry_id, "challenge_unlock", "challenge-1"
                ),
                1,
            )

        with self.assertRaises(HTTPException):
            with main.get_db() as db:
                main.debit_account_credits(
                    db,
                    self.user_id,
                    2,
                    f"challenge:{self.user_id}:challenge-2",
                    "challenge_unlock",
                    "challenge-2",
                )
        with main.get_db() as db:
            self.assertEqual(main.account_credit_balance(db, self.user_id), 1)

    def test_signed_webhook_grants_credits_once(self):
        reference = self.add_pending_payment()
        payload = {
            "event": "charge.success",
            "data": self.charge(reference),
        }
        body = json.dumps(payload).encode("utf-8")
        secret = "webhook-test-secret"
        signature = hmac.new(secret.encode(), body, hashlib.sha512).hexdigest()

        async def receive():
            return {"type": "http.request", "body": body, "more_body": False}

        async def process_webhook():
            request = main.Request(
                {"type": "http", "method": "POST", "path": "/api/webhook/paystack", "headers": []},
                receive,
            )
            return await main.paystack_webhook(request, signature)

        with patch.dict(os.environ, {"PAYSTACK_SECRET_KEY": secret}):
            first = asyncio.run(process_webhook())
            second = asyncio.run(process_webhook())

        self.assertEqual(first, {"received": True})
        self.assertEqual(second, {"received": True, "duplicate": True})
        with main.get_db() as db:
            self.assertEqual(main.account_credit_balance(db, self.user_id), 3)

    def test_payments_are_disabled_by_default(self):
        with patch.dict(
            os.environ,
            {
                "PAYMENTS_ENABLED": "false",
                "PAYSTACK_SECRET_KEY": "test-secret",
                "PAYSTACK_CALLBACK_URL": "http://localhost:5173/payment/return",
            },
        ):
            with self.assertRaises(HTTPException) as error:
                main.initialize_payment(
                    main.PaymentInitializeRequest(
                        tier_id="cand-tier-1",
                        email="candidate@example.com",
                    ),
                    {"sub": self.user_id},
                )
        self.assertEqual(error.exception.status_code, 503)

    def test_premium_challenge_requires_a_server_recorded_unlock(self):
        with main.get_db() as db:
            db.execute(
                """INSERT INTO challenges
                   (id, title, category, difficulty, points, description, requirements,
                    is_premium, cost, status)
                   VALUES ('premium-test', 'Premium Test', 'Go', 'Hard', 100, 'Task',
                           '', 1, 2, 'Active')"""
            )
            db.execute(
                "INSERT INTO credit_accounts (user_id, balance) VALUES (?, 4)",
                (self.user_id,),
            )

        with self.assertRaises(HTTPException) as error:
            with main.get_db() as db:
                main.require_challenge_access(db, self.user_id, "premium-test")
        self.assertEqual(error.exception.status_code, 403)

        unlocked = main.unlock_challenge(
            "premium-test",
            {"sub": self.user_id},
        )
        self.assertEqual(unlocked, {"unlocked": True, "balance": 2})
        with main.get_db() as db:
            main.require_challenge_access(db, self.user_id, "premium-test")


if __name__ == "__main__":
    unittest.main()
