((root) => {
  "use strict";

  function validTimestamp(value) {
    return value !== null && value !== undefined && value !== "" && Number.isFinite(new Date(Number(value)).getTime());
  }

  function validateBackup(data, { schemaVersion = 2, activeKey = "active" } = {}) {
    const errors = [];
    if (!data || typeof data !== "object" || data.format !== "folio-backup") {
      errors.push("Format Folio inconnu.");
    }
    if (!Number.isInteger(data?.schemaVersion) || data.schemaVersion < 1 || data.schemaVersion > schemaVersion) {
      errors.push("Version de sauvegarde non prise en charge.");
    }
    for (const key of ["books", "saved"]) {
      if (!Array.isArray(data?.[key])) errors.push(`Données manquantes : ${key}.`);
    }
    for (const key of ["sessions", "achievements"]) {
      if (data?.schemaVersion >= 2 && !Array.isArray(data?.[key])) errors.push(`Données manquantes : ${key}.`);
      else if (data?.[key] !== undefined && !Array.isArray(data[key])) errors.push(`Format invalide : ${key}.`);
    }
    if (errors.length) throw new Error(errors.join(" "));

    const books = data.books.map((book) => ({ ...book }));
    const saved = data.saved.map((item) => ({ ...item }));
    const sessions = (data.sessions || []).map((item) => ({ ...item }));
    const achievements = (data.achievements || []).map((item) => ({ ...item }));
    const ids = (items, key, label) => {
      const seen = new Set();
      for (const item of items) {
        const value = item?.[key];
        if (typeof value !== "string" || !value.trim()) errors.push(`Identifiant manquant dans ${label}.`);
        else if (seen.has(value)) errors.push(`Identifiant en double dans ${label} : ${value}.`);
        else seen.add(value);
      }
    };

    ids(books, "id", "livres");
    ids(saved, "id", "passages et fiches");
    ids(sessions, "id", "sessions");
    ids(achievements, "key", "accomplissements");

    const activeBooks = books.filter((book) => book.id === activeKey);
    if (activeBooks.length > 1) errors.push("Plus d’un livre actif dans la sauvegarde.");

    const uids = new Set();
    for (const book of books) {
      if (typeof book.uid !== "string" || !book.uid.trim()) errors.push("Un ouvrage ne possède pas d’identifiant stable.");
      else if (uids.has(book.uid)) errors.push(`Identifiant d’ouvrage en double : ${book.uid}.`);
      else uids.add(book.uid);

      if (typeof book.title !== "string" || !book.title.trim() || !Array.isArray(book.cards) || !book.cards.length) errors.push("Données de livre incomplètes (titre ou contenu absent).");
      if (book.id !== activeKey && book.id !== book.uid) errors.push(`Clé de stockage incohérente pour ${book.title || "un ouvrage"}.`);
      if (book.status && !["in-progress", "completed"].includes(book.status)) errors.push(`État de lecture invalide pour ${book.title || "un ouvrage"}.`);
      if (book.status === "completed" && !validTimestamp(book.completedAt)) errors.push(`Date de fin manquante pour ${book.title || "un ouvrage"}.`);
      if (book.readingProgress !== undefined && (!Number.isFinite(Number(book.readingProgress)) || Number(book.readingProgress) < 0 || Number(book.readingProgress) > 100)) errors.push(`Progression invalide pour ${book.title || "un ouvrage"}.`);
      if (book.accumulatedReadingTime !== undefined && (!Number.isFinite(Number(book.accumulatedReadingTime)) || Number(book.accumulatedReadingTime) < 0)) errors.push(`Temps de lecture invalide pour ${book.title || "un ouvrage"}.`);
      if (book.completedAt && !validTimestamp(book.completedAt)) errors.push(`Date de fin invalide pour ${book.title || "un ouvrage"}.`);
      if (Array.isArray(book.cards)) {
        const cardIds = new Set();
        for (const card of book.cards) {
          if (typeof card?.id !== "string" || typeof card?.text !== "string") errors.push(`Carte invalide dans ${book.title || "un ouvrage"}.`);
          else if (cardIds.has(card.id)) errors.push(`Carte en double dans ${book.title}.`);
          else cardIds.add(card.id);
        }
      }
    }

    for (const session of sessions) {
      if (!validTimestamp(session.startedAt) || !Number.isFinite(Number(session.duration)) || Number(session.duration) < 0 || typeof session.bookId !== "string") {
        errors.push("Session de lecture incomplète ou invalide.");
      }
    }
    for (const item of [...saved, ...sessions]) {
      if (typeof item.bookId !== "string" || !uids.has(item.bookId)) errors.push(`Relation vers un livre absent : ${item.bookId || "identifiant manquant"}.`);
    }
    for (const item of saved) {
      if (!validTimestamp(item.createdAt)) errors.push("Date d’enregistrement manquante ou invalide.");
      if ((item.type === "like" || item.type === "highlight") && typeof item.text !== "string") errors.push("Texte de passage manquant.");
    }
    for (const item of achievements) {
      if (!validTimestamp(item.unlockedAt)) errors.push("Date d’accomplissement manquante ou invalide.");
    }
    if (errors.length) throw new Error(errors.slice(0, 8).join(" "));

    for (const book of books) {
      book.status = book.status || "in-progress";
      book.author = typeof book.author === "string" && book.author.trim() ? book.author : "Auteur inconnu";
      book.importedAt = book.importedAt || Date.now();
      book.readingProgress = Number(book.readingProgress) || 0;
      book.accumulatedReadingTime = Number(book.accumulatedReadingTime) || 0;
    }
    return { books, saved, sessions, achievements };
  }

  root.FolioBackupFormat = Object.freeze({ validateBackup });
})(globalThis);
