ALTER TABLE profiles ADD COLUMN IF NOT EXISTS account_type text CHECK (account_type IN ('candidate', 'hirer', null));
