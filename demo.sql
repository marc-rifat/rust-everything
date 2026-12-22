\set ON_ERROR_STOP on
SET client_min_messages = warning;
BEGIN;

CREATE TEMP TABLE demo_old ON COMMIT DROP AS
SELECT id FROM app_user WHERE email = 'demo@example.com';

DELETE FROM auth_token WHERE user_id IN (SELECT id FROM demo_old);
DELETE FROM audit_log WHERE user_id IN (SELECT id FROM demo_old);
DELETE FROM savings_snapshot WHERE user_id IN (SELECT id FROM demo_old);
DELETE FROM savings_target WHERE user_id IN (SELECT id FROM demo_old);
DELETE FROM tx WHERE user_id IN (SELECT id FROM demo_old);
DELETE FROM account_label WHERE account_id IN (SELECT id FROM account WHERE user_id IN (SELECT id FROM demo_old));
DELETE FROM account WHERE user_id IN (SELECT id FROM demo_old);
DELETE FROM label WHERE user_id IN (SELECT id FROM demo_old);
DELETE FROM category WHERE user_id IN (SELECT id FROM demo_old);
DELETE FROM currency WHERE user_id IN (SELECT id FROM demo_old);
DELETE FROM app_user WHERE id IN (SELECT id FROM demo_old);

CREATE TEMP TABLE demo_user ON COMMIT DROP AS
WITH created AS (
    INSERT INTO app_user (email, display_name, password_hash)
    VALUES ('demo@example.com', 'Demo', '$2a$10$.2jejOA9YJXGJfnw.WLPrekAn87QVGKAnrMsZV4TkEQ6LBxL6bL8a')
    RETURNING id
)
SELECT id FROM created;

INSERT INTO currency (user_id, code)
SELECT u.id, c.code FROM demo_user u, (VALUES ('USD'), ('EUR'), ('GBP'), ('CAD'), ('JPY')) AS c (code);

INSERT INTO label (user_id, name, color)
SELECT u.id, l.name, l.color
FROM demo_user u, (VALUES
    ('Everyday', '#2563eb'), ('Emergency', '#dc2626'), ('Retirement', '#7c3aed'),
    ('Travel', '#0891b2'), ('Home', '#ca8a04'), ('Family', '#db2777'),
    ('Investing', '#16a34a'), ('Business', '#475569')
) AS l (name, color);

INSERT INTO category (user_id, name, type)
SELECT u.id, c.name, c.type
FROM demo_user u, (VALUES
    ('Salary', 'INCOME'), ('Freelance', 'INCOME'), ('Investments', 'INCOME'),
    ('Rental', 'INCOME'), ('Side Projects', 'INCOME'),
    ('Rent', 'EXPENSE'), ('Groceries', 'EXPENSE'), ('Dining Out', 'EXPENSE'),
    ('Transport', 'EXPENSE'), ('Utilities', 'EXPENSE'), ('Entertainment', 'EXPENSE'),
    ('Health', 'EXPENSE'), ('Subscriptions', 'EXPENSE'), ('Insurance', 'EXPENSE'),
    ('Education', 'EXPENSE'), ('Pets', 'EXPENSE'), ('Gifts', 'EXPENSE'), ('Loans', 'EXPENSE')
) AS c (name, type);

CREATE TEMP TABLE demo_account (name text, type text, balance numeric(19, 2), labels text[]) ON COMMIT DROP;
INSERT INTO demo_account VALUES
    ('Everyday Checking', 'CHECKING', 6420.18, '{Everyday}'),
    ('Joint Checking', 'CHECKING', 3875.40, '{Everyday,Family}'),
    ('Business Checking', 'CHECKING', 9120.55, '{Business}'),
    ('Bills Account', 'CHECKING', 2150.00, '{Home}'),
    ('Emergency Fund', 'SAVINGS', 24500.00, '{Emergency}'),
    ('High-Yield Savings', 'SAVINGS', 38240.77, '{Investing}'),
    ('House Down Payment', 'SAVINGS', 41800.00, '{Home,Family}'),
    ('Vacation Fund', 'SAVINGS', 3960.25, '{Travel}'),
    ('Retirement Savings', 'SAVINGS', 67315.90, '{Retirement,Investing}'),
    ('Kids College Fund', 'SAVINGS', 15480.00, '{Family}'),
    ('Tax Reserve', 'SAVINGS', 7200.00, '{Business}'),
    ('Wallet', 'CASH', 185.00, '{Everyday}'),
    ('Home Safe', 'CASH', 1200.00, '{Emergency,Home}'),
    ('Travel Cash', 'CASH', 340.00, '{Travel}'),
    ('Rewards Card', 'CREDIT', -1284.63, '{Everyday}'),
    ('Travel Card', 'CREDIT', -642.10, '{Travel}'),
    ('Business Card', 'CREDIT', -2310.47, '{Business}'),
    ('Store Card', 'CREDIT', -158.92, '{Family}');

INSERT INTO account (user_id, name, type, balance, currency, updated_at)
SELECT u.id, a.name, a.type, a.balance, 'USD', now() FROM demo_user u, demo_account a;

INSERT INTO account_label (account_id, label_id)
SELECT a.id, l.id
FROM demo_user u
JOIN account a ON a.user_id = u.id
JOIN demo_account d ON d.name = a.name
JOIN label l ON l.user_id = u.id AND l.name = ANY (d.labels);

INSERT INTO tx (user_id, account_id, category_id, amount, type, description, updated_at)
SELECT u.id, a.id, c.id, e.amount, c.type, e.description,
       now() - make_interval(days => ascii(e.description) * length(e.description) % 60)
FROM demo_user u
CROSS JOIN (VALUES
    ('Salary', 'Everyday Checking', 7850.00, 'Monthly salary'),
    ('Salary', 'Joint Checking', 5200.00, 'Partner salary'),
    ('Salary', 'Retirement Savings', 620.00, 'Employer match'),
    ('Freelance', 'Business Checking', 1800.00, 'Website retainer'),
    ('Freelance', 'Business Checking', 950.00, 'Design consulting'),
    ('Freelance', 'Business Checking', 420.00, 'Technical writing'),
    ('Investments', 'High-Yield Savings', 142.60, 'Savings interest'),
    ('Investments', 'Retirement Savings', 215.35, 'Index fund dividends'),
    ('Investments', 'High-Yield Savings', 88.10, 'Bond interest'),
    ('Rental', 'Joint Checking', 1350.00, 'Garage apartment'),
    ('Rental', 'Joint Checking', 120.00, 'Parking space'),
    ('Side Projects', 'Business Checking', 310.00, 'App sales'),
    ('Side Projects', 'Business Checking', 75.50, 'Newsletter sponsors'),
    ('Side Projects', 'Everyday Checking', 140.00, 'Photo licensing'),
    ('Rent', 'Bills Account', 2450.00, 'Apartment rent'),
    ('Rent', 'Business Checking', 280.00, 'Desk at coworking space'),
    ('Rent', 'Bills Account', 95.00, 'Storage unit'),
    ('Groceries', 'Rewards Card', 640.00, 'Weekly supermarket'),
    ('Groceries', 'Joint Checking', 180.00, 'Farmers market'),
    ('Groceries', 'Rewards Card', 110.00, 'Bulk store'),
    ('Groceries', 'Wallet', 45.00, 'Corner bakery'),
    ('Dining Out', 'Rewards Card', 260.00, 'Restaurants'),
    ('Dining Out', 'Rewards Card', 85.00, 'Coffee'),
    ('Dining Out', 'Joint Checking', 120.00, 'Friday takeaway'),
    ('Transport', 'Everyday Checking', 132.00, 'Transit pass'),
    ('Transport', 'Rewards Card', 165.00, 'Fuel'),
    ('Transport', 'Rewards Card', 60.00, 'Ride shares'),
    ('Transport', 'Everyday Checking', 48.00, 'Car wash and parking'),
    ('Utilities', 'Bills Account', 118.40, 'Electricity'),
    ('Utilities', 'Bills Account', 64.20, 'Natural gas'),
    ('Utilities', 'Bills Account', 51.14, 'Water'),
    ('Utilities', 'Bills Account', 70.00, 'Home internet'),
    ('Utilities', 'Bills Account', 90.00, 'Mobile phones'),
    ('Utilities', 'Bills Account', 32.50, 'Recycling and trash'),
    ('Entertainment', 'Rewards Card', 75.00, 'Concerts and cinema'),
    ('Entertainment', 'Rewards Card', 40.00, 'Books'),
    ('Entertainment', 'Rewards Card', 55.00, 'Board games night'),
    ('Entertainment', 'Travel Card', 220.00, 'Weekend trips'),
    ('Health', 'Everyday Checking', 65.00, 'Gym membership'),
    ('Health', 'Everyday Checking', 48.00, 'Yoga classes'),
    ('Health', 'Rewards Card', 35.00, 'Pharmacy'),
    ('Health', 'Joint Checking', 90.00, 'Dental plan'),
    ('Subscriptions', 'Rewards Card', 17.99, 'Video streaming'),
    ('Subscriptions', 'Rewards Card', 11.99, 'Music streaming'),
    ('Subscriptions', 'Rewards Card', 9.99, 'Cloud storage'),
    ('Subscriptions', 'Business Card', 54.00, 'Design software'),
    ('Subscriptions', 'Business Card', 21.00, 'Code hosting'),
    ('Subscriptions', 'Rewards Card', 14.50, 'Digital newspaper'),
    ('Subscriptions', 'Business Card', 12.00, 'Password manager'),
    ('Insurance', 'Bills Account', 145.00, 'Car insurance'),
    ('Insurance', 'Bills Account', 28.00, 'Renters insurance'),
    ('Insurance', 'Joint Checking', 76.00, 'Life insurance'),
    ('Education', 'Joint Checking', 320.00, 'After-school program'),
    ('Education', 'Rewards Card', 39.00, 'Online courses'),
    ('Education', 'Joint Checking', 110.00, 'Piano lessons'),
    ('Pets', 'Rewards Card', 72.00, 'Dog food'),
    ('Pets', 'Joint Checking', 44.00, 'Pet insurance'),
    ('Pets', 'Wallet', 60.00, 'Dog walker'),
    ('Gifts', 'Store Card', 80.00, 'Birthdays'),
    ('Gifts', 'Everyday Checking', 100.00, 'Charity'),
    ('Loans', 'Bills Account', 385.00, 'Car loan'),
    ('Loans', 'Bills Account', 290.00, 'Student loan')
) AS e (category, account, amount, description)
JOIN category c ON c.user_id = u.id AND c.name = e.category
JOIN account a ON a.user_id = u.id AND a.name = e.account;

INSERT INTO savings_target (user_id, name, type, amount, interest_rate, monthly_payment, savings_apy)
SELECT u.id, t.name, t.type, t.amount, t.rate, t.payment, t.apy
FROM demo_user u, (VALUES
    ('Quarter of a million', 'SAVINGS', 250000.00, NULL, NULL, 4.2500),
    ('House down payment', 'SAVINGS', 300000.00, NULL, NULL, 4.2500),
    ('Kitchen renovation', 'SAVINGS', 235000.00, NULL, NULL, NULL),
    ('Family trip to Japan', 'SAVINGS', 226000.00, NULL, NULL, NULL),
    ('New car, paid in cash', 'SAVINGS', 260000.00, NULL, NULL, 3.9000),
    ('One year off work', 'SAVINGS', 340000.00, NULL, NULL, 4.0000),
    ('College fund', 'SAVINGS', 420000.00, NULL, NULL, 4.5000),
    ('Early retirement', 'SAVINGS', 1200000.00, NULL, NULL, 5.0000),
    ('Mortgage payoff', 'LOAN_PAYOFF', 310000.00, 5.8500, 2150.00, 4.2500),
    ('Business loan', 'LOAN_PAYOFF', 245000.00, 7.2000, 2900.00, NULL),
    ('Car loan', 'LOAN_PAYOFF', 14200.00, 4.9000, 385.00, NULL),
    ('Student loan', 'LOAN_PAYOFF', 21800.00, 3.7500, 290.00, NULL)
) AS t (name, type, amount, rate, payment, apy);

INSERT INTO savings_snapshot (user_id, at, total)
SELECT u.id, now() - make_interval(days => d),
       round((s.total * (1 - 0.62 * d / 730.0) + CASE WHEN d = 0 THEN 0 ELSE 2600 * sin(d / 23.0) + 1100 * sin(d / 6.5) END)::numeric, 2)
FROM demo_user u,
     (SELECT sum(balance) AS total FROM demo_account) s,
     generate_series(730, 0, -1) AS d;

INSERT INTO audit_log (user_id, at, action, entity_type, entity_id, details)
SELECT user_id, at, action, entity_type, entity_id, details
FROM (
    SELECT u.id AS user_id, now() - interval '730 days' + a.id % 97 * interval '1 minute' AS at, 'CREATED' AS action,
           'ACCOUNT' AS entity_type, a.id AS entity_id,
           format('''%s'' — %s · USD · balance %s', a.name, lower(a.type), round(a.balance * 0.38, 2)) AS details
    FROM demo_user u JOIN account a ON a.user_id = u.id
    UNION ALL
    SELECT u.id, now() - interval '729 days' + t.id % 97 * interval '1 minute', 'CREATED', 'ENTRY', t.id,
           format('''%s'' — %s %s (%s · %s)', t.description, lower(t.type), t.amount, c.name, a.name)
    FROM demo_user u JOIN tx t ON t.user_id = u.id JOIN category c ON c.id = t.category_id JOIN account a ON a.id = t.account_id
    UNION ALL
    SELECT u.id, now() - make_interval(days => m * 30, mins => (a.id % 97)::int), 'UPDATED', 'ACCOUNT', a.id,
           format('''%s'': balance %s → %s', a.name,
                  round(a.balance * (1 - 0.62 * (m + 1) / 24.0), 2), round(a.balance * (1 - 0.62 * m / 24.0), 2))
    FROM demo_user u JOIN account a ON a.user_id = u.id, generate_series(0, 23) AS m
    UNION ALL
    SELECT u.id, now() - make_interval(days => d, hours => 2), 'LOGIN', 'SESSION', u.id, 'Signed in'
    FROM demo_user u, generate_series(1, 728, 7) AS d
) AS history
ORDER BY at;

COMMIT;
