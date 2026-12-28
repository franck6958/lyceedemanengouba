import { z } from "zod";

/** What is tried first on a school's site, digits and signs removed. */
const COMMON = new Set(
  `password passw pass passe motdepasse mdp secret admin administrateur root user
  login connexion azerty azertyuiop qwerty qwertyuiop qwertz bonjour bonsoir
  salut hello welcome bienvenue soleil doudou loulou chouchou amour jetaime
  iloveyou princesse prince football foot chocolat marseille dragon monkey
  letmein changeme test demo jesus jesuschrist dieu maman papa famille
  cameroun cameroon douala yaounde nkongsamba manengouba lymankong mbanga
  lycee lyceedumanengouba lyceemanengouba college ecole school eleve etudiant
  parent professeur prof enseignant teacher direction proviseur censeur
  intendant noel vacances janvier fevrier mars avril mai juin juillet aout
  septembre octobre novembre decembre`.split(/\s+/)
);

/** One letter repeated, or a run of the alphabet, around some digits. */
const isCommon = (password: string) => {
  const letters = password
    .normalize("NFD")
    .replace(/[^A-Za-z]/g, "")
    .toLowerCase();
  return (
    COMMON.has(letters) ||
    /^(.)\1*$/.test(letters) ||
    "abcdefghijklmnopqrstuvwxyz".includes(letters)
  );
};

/** Password policy for setting/changing a password: 8+ chars with letters and
 *  digits, not one everybody tries, and no longer than what bcrypt compares. */
export const passwordSchema = z
  .string()
  .min(8, "weak")
  .refine((p) => new TextEncoder().encode(p).length <= 72, "weak")
  .regex(/[A-Za-z]/, "weak")
  .regex(/\d/, "weak")
  .refine((p) => !isCommon(p), "weak");

export const loginSchema = z.object({
  /** An e-mail, a pupil's matricule or a parent's phone number. */
  email: z.string().trim().min(3).max(200),
  password: z.string().min(6).max(500),
  /** Second step, asked for once the password is right. */
  code: z.string().trim().max(40).optional(),
});

export type LoginValues = z.infer<typeof loginSchema>;
