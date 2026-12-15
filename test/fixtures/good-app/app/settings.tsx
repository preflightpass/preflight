export async function deleteAccount() { await fetch("/api/delete-account", { method: "POST" }); }
