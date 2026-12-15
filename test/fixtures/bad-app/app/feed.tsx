const API = "http://localhost:3000/api";
export async function createPost(text) { return db.collection("posts").add({ text }); }
