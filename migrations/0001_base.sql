CREATE TABLE documents (
  collection TEXT NOT NULL,
  id TEXT NOT NULL,
  donnees TEXT NOT NULL,
  PRIMARY KEY (collection, id)
);
CREATE TABLE compteurs (
  cle TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  cree INTEGER NOT NULL
);
