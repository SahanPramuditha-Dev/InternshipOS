interface PasswordStrength {
  score: number;
  label: string;
  colorClass: string;
}

export function assessPasswordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, label: "Not entered", colorClass: "bg-slate-300" };
  if (password.length < 6) return { score: 1, label: "Too short", colorClass: "bg-rose-600" };

  const characterTypes = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /\d/.test(password),
    /[^a-zA-Z0-9]/.test(password)
  ].filter(Boolean).length;
  const score = Math.min(4, 1 + Number(password.length >= 10) + Math.min(2, characterTypes - 1));
  const levels: Record<number, Pick<PasswordStrength, "label" | "colorClass">> = {
    1: { label: "Weak", colorClass: "bg-rose-600" },
    2: { label: "Fair", colorClass: "bg-amber-600" },
    3: { label: "Good", colorClass: "bg-teal-700" },
    4: { label: "Strong", colorClass: "bg-teal-700" }
  };

  return { score, ...levels[score] };
}
