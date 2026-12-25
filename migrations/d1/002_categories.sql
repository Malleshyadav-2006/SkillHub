-- Add automatic category tags column to skills
alter table skills add column categories text not null default '[]';
