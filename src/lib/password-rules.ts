const hasLetter = (password: string) => /[A-Za-zÀ-ÿ]/.test(password);
const hasNumber = (password: string) => /\d/.test(password);
const hasSymbol = (password: string) => /[^A-Za-zÀ-ÿ0-9]/.test(password);

export function meetsPasswordRequirements(password: string) {
  return password.length >= 8 && hasLetter(password) && hasNumber(password) && hasSymbol(password);
}

export function getPasswordStrength(password: string) {
  if (!password) return { label: 'Digite uma senha', progress: 0, color: '#DDE5E1' };

  const checks = [password.length >= 8, hasLetter(password), hasNumber(password), hasSymbol(password)];
  const score = checks.filter(Boolean).length;

  if (meetsPasswordRequirements(password)) return { label: 'Senha forte', progress: 100, color: '#62A995' };
  if (password.length < 8 || score <= 1) return { label: 'Senha fraca', progress: 30, color: '#C96F6F' };
  return { label: 'Senha média', progress: 65, color: '#D0A14B' };
}
