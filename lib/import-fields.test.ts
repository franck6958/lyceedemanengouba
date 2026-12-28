import assert from "node:assert/strict";
import { test } from "node:test";
import {
  TEMPLATE_EXAMPLE, TEMPLATE_HEADERS, buildRow, classKey, delimiterOf, mapHeaders, nameKey, phoneKey,
  splitClasses, subjectKey,
} from "./import-fields";
import { importStaffRowSchema, importStudentRowSchema } from "./validation/import";

test("a class is found however it is written", () => {
  for (const written of ["1ere a esp", "1ère A Espagnol", "1e A-Esp", "Première A Esp", " 1ÈRE  A  ESP "]) {
    assert.equal(classKey(written), classKey("1ère A Esp"), written);
  }
  assert.equal(classKey("Terminale A Arabe"), classKey("Tle A Arb"));
  assert.equal(classKey("form1"), classKey("Form 1"));
  assert.equal(classKey("2de C"), classKey("2nde C"));
});

test("classes that differ stay apart", () => {
  const names = [
    "6ème", "5ème", "4ème", "3ème", "2nde A", "2nde C", "1ère A", "1ère C", "1ère D", "1ère E", "1ère TI",
    "Tle A", "Tle C", "Tle D", "Tle E", "Tle TI", "Form 1", "Form 2", "Lower Sixth Arts", "Upper Sixth Arts",
    ...["4ème", "3ème", "2nde A", "1ère A", "Tle A"].flatMap((c) => ["All", "Esp", "Chi", "Arb"].map((l) => `${c} ${l}`)),
  ];
  assert.equal(new Set(names.map(classKey)).size, names.length);
});

test("names and numbers", () => {
  assert.equal(nameKey("NKOLO", "Paul"), nameKey("Paul Nkolo"));
  assert.equal(nameKey("Épée", "Éric"), nameKey("epee eric"));
  assert.notEqual(nameKey("Nkolo Paul"), nameKey("Nkolo Pauline"));
  assert.equal(phoneKey("+237 699 00 00 00"), phoneKey("699000000"));
  assert.equal(phoneKey("12"), "");
});

test("a date or a gender that is not understood is refused, not dropped", () => {
  const map = mapHeaders(["Nom", "Prénom", "Sexe", "Date de naissance"], "students");
  const check = (gender: string, dob: string) =>
    importStudentRowSchema.safeParse(buildRow(map, ["A", "B", gender, dob])).error?.issues[0].message;
  assert.equal(check("fille", "14/05/2010"), undefined);
  assert.equal(check("", ""), undefined);
  assert.equal(check("F", "mai 2010"), "dob_format");
  assert.equal(check("F", "31/02/2010"), "dob_format");
  assert.equal(check("X", ""), "gender_format");
});

test("the subject and the classes of a teacher", () => {
  assert.equal(subjectKey("MATHS"), subjectKey("Mathématiques"));
  assert.equal(subjectKey("Education a la citoyennete"), subjectKey("Éducation à la citoyenneté"));
  // The code of chemistry, and Chinese in the name of a class: neither is guessed.
  assert.notEqual(subjectKey("CHI"), subjectKey("Chimie"));
  assert.deepEqual(splitClasses("3ème, 4ème All / 2nde C;Form 1 +"), ["3ème", "4ème All", "2nde C", "Form 1"]);
  assert.deepEqual(splitClasses(undefined), []);

  const map = mapHeaders(TEMPLATE_HEADERS.staff, "staff");
  assert.equal(Object.keys(map).length, TEMPLATE_HEADERS.staff.length);
  const check = (subjectName?: string, classNames?: string) =>
    importStaffRowSchema.safeParse({ lastName: "A", firstName: "B", subjectName, classNames }).error?.issues[0].message;
  assert.equal(importStaffRowSchema.safeParse(buildRow(map, TEMPLATE_EXAMPLE.staff)).success, true);
  assert.equal(check(), undefined);
  assert.equal(check("", ""), undefined);
  assert.equal(check("Maths", " , "), "classes_missing");
  assert.equal(check("", "3ème"), "subject_missing");
});

test("commas between classes are not taken for columns", () => {
  assert.equal(delimiterOf("\uFEFFnom;prenom;classes\r\nA;B;6ème, 5ème, 4ème, 3ème, Form 1"), ";");
  assert.equal(delimiterOf('nom,prenom,classes\nA,B,"6ème; 5ème; 4ème; 3ème"'), ",");
  assert.equal(delimiterOf("nom\tprenom\nA\tB"), "\t");
  assert.equal(delimiterOf("nom"), ";");
});
