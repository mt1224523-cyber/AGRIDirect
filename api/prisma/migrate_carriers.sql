-- Add isValidated column to carriers table if not exists
-- This is a workaround because Prisma client regeneration is blocked

-- For SQLite, we need to recreate the table to add a column with default value
-- First check if the column exists
SELECT sql FROM sqlite_master WHERE type='table' AND name='carriers';
