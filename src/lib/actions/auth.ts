"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActiveEvent, getParticipantRecord } from "@/lib/auth";
import { getAppUrl, getSupabaseConfigIssue, isSupabaseConfigured } from "@/lib/env";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validations/auth";
import { sanitizeRedirectPath } from "@/lib/utils";

export interface ActionState {
  ok: boolean;
  error?: string;
  message?: string;
}

export async function loginAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const configIssue = getSupabaseConfigIssue();
  if (configIssue) {
    return {
      ok: false,
      error: configIssue,
    };
  }

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid login credentials.",
    };
  }

  const supabase = await createClient();
  const { error, data } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return {
      ok: false,
      error: error.message || "Invalid email or password.",
    };
  }

  const nextPath = sanitizeRedirectPath(
    String(formData.get("next") || "/dashboard")
  );

  // Verify the authenticated user's profile & role from public.profiles
  if (data.user) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .maybeSingle<{ role: string }>();

    if (profileError) {
      return {
        ok: false,
        error: `Signed in, but unable to read your profile (${profileError.message}). Ensure Supabase migrations and table GRANT permissions are applied.`,
      };
    }

    if (!profile) {
      return {
        ok: false,
        error:
          "Signed in, but no matching row was found in public.profiles for this user.",
      };
    }

    if (data.user.user_metadata?.must_change_password === true && profile.role !== "admin") {
      revalidatePath("/", "layout");
      redirect("/change-password");
    }

    if (!formData.get("next") && profile.role === "admin") {
      revalidatePath("/", "layout");
      redirect("/admin/dashboard");
    }
  }

  revalidatePath("/", "layout");
  redirect(nextPath);
}

export async function registerAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const configIssue = getSupabaseConfigIssue();
  if (configIssue) {
    return {
      ok: false,
      error: configIssue,
    };
  }

  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid registration details.",
    };
  }

  const supabase = await createClient();
  const appUrl = getAppUrl();

  const { error, data } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${appUrl}/auth/callback?next=/join-event`,
      data: {
        // Role is strictly enforced as 'participant' inside PostgreSQL handle_new_user() trigger
        display_name: parsed.data.fullName,
        full_name: parsed.data.fullName,
      },
    },
  });

  if (error) {
    return {
      ok: false,
      error: error.message || "Unable to create account.",
    };
  }

  // When email confirmation is disabled in Supabase, signUp() creates an active session immediately.
  if (data.session) {
    revalidatePath("/", "layout");
    redirect("/join-event");
  }

  return {
    ok: true,
    message:
      "Registration successful! Please check your email inbox to verify your account before logging in.",
  };
}

export async function forgotPasswordAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const configIssue = getSupabaseConfigIssue();
  if (configIssue) {
    return {
      ok: false,
      error: configIssue,
    };
  }

  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Enter a valid email address.",
    };
  }

  const supabase = await createClient();
  const appUrl = getAppUrl();

  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: `${appUrl}/auth/callback?next=/forgot-password?mode=reset`,
    }
  );

  if (error) {
    return {
      ok: false,
      error: error.message || "Could not send password reset email.",
    };
  }

  return {
    ok: true,
    message:
      "If an account exists for that email, a password reset link has been sent.",
  };
}

export async function resetPasswordAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Supabase is not configured.",
    };
  }

  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid password.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
    data: {
      must_change_password: false,
    },
  });

  if (error) {
    return {
      ok: false,
      error: error.message || "Failed to update password.",
    };
  }

  return {
    ok: true,
    message: "Your password has been updated. You can now continue to your dashboard.",
  };
}

export async function changePasswordAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const configIssue = getSupabaseConfigIssue();
  if (configIssue) {
    return { ok: false, error: configIssue };
  }

  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid password.",
    };
  }

  if (parsed.data.password === "Welcome@12345") {
    return {
      ok: false,
      error: "Please choose a new personal password instead of the default password.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      error: "Your session has expired. Please sign in again.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
    data: {
      must_change_password: false,
    },
  });

  if (error) {
    return {
      ok: false,
      error: error.message || "Failed to update password.",
    };
  }

  const activeEvent = await getActiveEvent();
  const participant = activeEvent
    ? await getParticipantRecord(activeEvent.id, user.id)
    : null;

  revalidatePath("/", "layout");
  redirect(participant ? "/dashboard" : "/join-event");
}

export async function logoutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect("/login");
}
