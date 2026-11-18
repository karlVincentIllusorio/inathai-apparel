import { createContext, useContext, useState } from "react";

const AuthContext = createContext(null);

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

// TEMPORARY mock auth in localStorage. Replace with Spring Boot + JWT later.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => read("inathai_user", null));

  const save = (u) => {
    setUser(u);
    if (u) localStorage.setItem("inathai_user", JSON.stringify(u));
    else localStorage.removeItem("inathai_user");
  };

  const register = ({ confirm, agree, ...data }) => {
    const users = read("inathai_users", []);
    const email = data.email.trim().toLowerCase();
    if (users.some((u) => u.email === email)) {
      return { ok: false, error: "An account with this email already exists." };
    }
    const newUser = { ...data, email };
    localStorage.setItem("inathai_users", JSON.stringify([...users, newUser]));
    const { password, ...safe } = newUser;
    save(safe);
    return { ok: true };
  };

  const login = (email, pass) => {
    const found = read("inathai_users", []).find(
      (u) => u.email === email.trim().toLowerCase() && u.password === pass,
    );
    if (!found) return { ok: false, error: "Incorrect email or password." };
    const { password, ...safe } = found;
    save(safe);
    return { ok: true };
  };

  const updateProfile = ({ currentPassword, newPassword, ...fields }) => {
    const users = read("inathai_users", []);
    const i = users.findIndex((u) => u.email === user.email);
    if (i < 0)
      return { ok: false, error: "Account not found. Please log in again." };
    if (newPassword) {
      if (users[i].password !== currentPassword)
        return { ok: false, error: "Current password is incorrect." };
      if (newPassword.length < 8)
        return {
          ok: false,
          error: "New password must be at least 8 characters.",
        };
      users[i].password = newPassword;
    }
    users[i] = {
      ...users[i],
      ...fields,
      email: fields.email.trim().toLowerCase(),
    };
    localStorage.setItem("inathai_users", JSON.stringify(users));
    const { password, ...safe } = users[i];
    save(safe);
    return { ok: true };
  };

  const logout = () => save(null);

  return (
    <AuthContext.Provider
      value={{ user, register, login, updateProfile, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
