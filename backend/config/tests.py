from django.test import SimpleTestCase

from .database_url import database_from_url

NEON_STYLE_URL = (
    "postgresql://neon_user:s3cret@ep-example-123.ap-southeast-1.aws.neon.tech/neondb"
    "?sslmode=require"
)


class DatabaseFromUrlTests(SimpleTestCase):
    def test_a_normal_connection_string_is_split_into_settings(self):
        config = database_from_url(NEON_STYLE_URL)
        self.assertEqual(config["ENGINE"], "django.db.backends.postgresql")
        self.assertEqual(config["NAME"], "neondb")
        self.assertEqual(config["USER"], "neon_user")
        self.assertEqual(config["PASSWORD"], "s3cret")
        self.assertEqual(config["HOST"], "ep-example-123.ap-southeast-1.aws.neon.tech")
        self.assertEqual(config["PORT"], "5432")
        self.assertEqual(config["OPTIONS"]["sslmode"], "require")

    def test_a_waiting_time_is_added_for_sleeping_databases(self):
        self.assertEqual(database_from_url(NEON_STYLE_URL)["OPTIONS"]["connect_timeout"], "30")

    def test_a_given_waiting_time_is_kept(self):
        config = database_from_url("postgresql://u:p@host/db?connect_timeout=5")
        self.assertEqual(config["OPTIONS"]["connect_timeout"], "5")

    def test_percent_encoded_characters_in_the_password_are_decoded(self):
        config = database_from_url("postgresql://u:p%40ss%3Aword%2F@host/db")
        self.assertEqual(config["PASSWORD"], "p@ss:word/")

    def test_an_explicit_port_is_used(self):
        self.assertEqual(database_from_url("postgresql://u:p@host:6543/db")["PORT"], "6543")

    def test_the_short_scheme_name_is_accepted(self):
        self.assertEqual(database_from_url("postgres://u:p@host/db")["NAME"], "db")

    def test_extra_options_are_passed_on(self):
        config = database_from_url("postgresql://u:p@host/db?sslmode=require&channel_binding=require")
        self.assertEqual(config["OPTIONS"]["sslmode"], "require")
        self.assertEqual(config["OPTIONS"]["channel_binding"], "require")

    def test_other_kinds_of_address_are_rejected(self):
        for url in ("mysql://u:p@host/db", "http://host/db", "host/db", ""):
            with self.assertRaises(ValueError, msg=url):
                database_from_url(url)

    def test_a_missing_host_or_database_name_is_rejected(self):
        for url in ("postgresql:///db", "postgresql://u:p@host", "postgresql://u:p@host/"):
            with self.assertRaises(ValueError, msg=url):
                database_from_url(url)

    def test_errors_never_reveal_the_password(self):
        with self.assertRaises(ValueError) as caught:
            database_from_url("mysql://user:topsecret@host/db")
        self.assertNotIn("topsecret", str(caught.exception))


class HealthCheckTests(SimpleTestCase):
    # SimpleTestCase forbids any database access, so these tests prove that the
    # health page never touches the database.

    def test_it_answers_ok_without_logging_in(self):
        response = self.client.get("/api/health/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_head_requests_work_and_posts_do_not(self):
        self.assertEqual(self.client.head("/api/health/").status_code, 200)
        self.assertEqual(self.client.post("/api/health/").status_code, 405)