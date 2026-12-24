const fs = require('fs');
if (fs.existsSync('.env.local')) {
  const envText = fs.readFileSync('.env.local', 'utf-8');
  for (const line of envText.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx !== -1) {
      const k = trimmed.substring(0, idx).trim();
      const v = trimmed.substring(idx + 1).trim().replace(/^['"]|['"]$/g, '');
      process.env[k] = v;
    }
  }
}

const { createClient } = require('@supabase/supabase-js');
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.log('No supabase credentials');
  process.exit(0);
}
const supabase = createClient(url, key);
async function run() {
  const { data, error } = await supabase.from('leads').select('*').limit(3);
  if (error) {
    console.error('Error fetching leads:', error);
  } else {
    console.log('Total leads found:', data.length);
    if (data.length > 0) {
      console.log('Leads columns:', Object.keys(data[0]));
      console.log('Sample lead:', data[0]);
    }
  }
}
run();

