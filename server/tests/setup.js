process.env.NODE_ENV = 'test';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/taskflow-test-placeholder';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_for_jest_suite_12345';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_for_jest_suite_67890';
process.env.CLIENT_URL = 'http://localhost:5173';
