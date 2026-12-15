import { supabase } from "../lib/supabase";
export async function signUpUser(email, password) { return supabase.auth.signUp({ email, password }); }
export async function sendOtp(phone) { return supabase.auth.signInWithOtp({ phone }); }
