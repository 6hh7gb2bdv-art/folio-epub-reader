const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "..", "backup-format.js"), "utf8");
const sandbox = {};
vm.runInNewContext(source, sandbox, { filename: "backup-format.js" });
const { validateBackup } = sandbox.FolioBackupFormat;

function validBackup() {
  return {
    format: "folio-backup",
    schemaVersion: 2,
    books: [{
      id: "active",
      uid: "book-a",
      title: "Le livre",
      cards: [{ id: "book-a-0", text: "Un passage." }],
    }],
    saved: [{
      id: "like-book-a-0",
      type: "like",
      bookId: "book-a",
      cardId: "book-a-0",
      text: "Un passage.",
      createdAt: Date.now(),
    }],
    sessions: [{ id: "session-1", bookId: "book-a", startedAt: Date.now(), duration: 1200 }],
    achievements: [{ key: "first-reading", unlockedAt: Date.now() }],
  };
}

test("accepts a complete backup and normalizes optional book metadata", () => {
  const result = validateBackup(validBackup());
  assert.equal(result.books.length, 1);
  assert.equal(result.books[0].status, "in-progress");
  assert.ok(result.books[0].importedAt > 0);
  assert.equal(result.saved[0].bookId, "book-a");
});

test("accepts a version 1 backup and initializes the version 2 stores", () => {
  const legacy = validBackup();
  legacy.schemaVersion = 1;
  delete legacy.sessions;
  delete legacy.achievements;
  const result = validateBackup(legacy);
  assert.equal(result.sessions.length, 0);
  assert.equal(result.achievements.length, 0);
});

test("rejects unsupported schema versions and missing version 2 stores", () => {
  const unsupported = validBackup();
  unsupported.schemaVersion = 3;
  assert.throws(() => validateBackup(unsupported), /Version de sauvegarde/);

  const missingStore = validBackup();
  delete missingStore.sessions;
  assert.throws(() => validateBackup(missingStore), /Données manquantes : sessions/);
});

test("rejects duplicate identifiers and card IDs", () => {
  const duplicateSavedId = validBackup();
  duplicateSavedId.saved.push({ ...duplicateSavedId.saved[0] });
  assert.throws(() => validateBackup(duplicateSavedId), /Identifiant en double/);

  const duplicateCardId = validBackup();
  duplicateCardId.books[0].cards.push({ ...duplicateCardId.books[0].cards[0] });
  assert.throws(() => validateBackup(duplicateCardId), /Carte en double/);
});

test("rejects broken book relationships and incomplete passage text", () => {
  const brokenRelation = validBackup();
  brokenRelation.saved[0].bookId = "missing-book";
  assert.throws(() => validateBackup(brokenRelation), /Relation vers un livre absent/);

  const missingText = validBackup();
  delete missingText.saved[0].text;
  assert.throws(() => validateBackup(missingText), /Texte de passage manquant/);
});

test("rejects inconsistent storage keys and invalid reading sessions", () => {
  const wrongKey = validBackup();
  wrongKey.books[0].id = "another-key";
  assert.throws(() => validateBackup(wrongKey), /Clé de stockage incohérente/);

  const invalidSession = validBackup();
  invalidSession.sessions[0].duration = -1;
  assert.throws(() => validateBackup(invalidSession), /Session de lecture incomplète ou invalide/);
});
