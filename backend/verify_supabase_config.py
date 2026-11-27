from app.core.config import get_settings

settings = get_settings()

print("Supabase URL configured:", bool(settings.supabase_url))
print("Service role key configured:", bool(settings.supabase_service_role_key))
print("Bucket name:", settings.supabase_bucket_name)
print("Supabase fully configured:", settings.supabase_is_configured)