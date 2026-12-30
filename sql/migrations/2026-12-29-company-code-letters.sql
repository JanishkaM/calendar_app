ALTER TABLE companies
  DROP CONSTRAINT companies_code_six_digits_chk,
  MODIFY code CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  ADD CONSTRAINT companies_code_six_letters_chk
    CHECK (code REGEXP '^[A-Z]{6}$');
