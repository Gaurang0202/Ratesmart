-- Enable pg_trgm for fuzzy search on product names
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Enable uuid-ossp for UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Performance settings (applied at session level for migrations)
ALTER DATABASE ratesmart SET synchronous_commit = 'off';
ALTER DATABASE ratesmart SET checkpoint_completion_target = 0.9;
