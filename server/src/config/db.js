const mongoose = require('mongoose');

let transactionSupport = false;

function isTransactionSupported(hello) {
  return Boolean(hello && (hello.setName || hello.msg === 'isdbgrid'));
}

async function detectTransactionSupport(connection = mongoose.connection) {
  if (!connection.db) {
    return false;
  }

  const hello = await connection.db.admin().command({ hello: 1 });
  return isTransactionSupported(hello);
}

async function connectDB(mongoUri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(mongoUri);
  transactionSupport = await detectTransactionSupport();
  return mongoose.connection;
}

function supportsTransactions() {
  return transactionSupport;
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  transactionSupport = false;
}

module.exports = {
  connectDB,
  disconnectDB,
  detectTransactionSupport,
  isTransactionSupported,
  supportsTransactions,
};
