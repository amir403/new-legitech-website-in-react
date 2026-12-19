-- Shop for LegiTech.io (products, options, discount codes, order files).
-- For one.com, where artisan migrations can't run: import ONCE in phpMyAdmin on the live database,
-- after the database.sql from the first release. It only adds tables and columns and the 4 starter
-- products; existing orders, content and settings are not changed.
-- Same result as these migrations, which it also records as run:
--   2026_12_18_000001_create_shop_tables, 2026_12_18_000002_add_shop_items_to_orders,
--   2026_12_19_000001_create_discount_codes, 2026_12_19_000002_create_order_files

SET NAMES utf8mb4;


-- 2026_12_18_000001_create_shop_tables
create table `products` (`id` bigint unsigned not null auto_increment primary key, `slug` varchar(255) not null, `name` varchar(255) not null, `category` varchar(60) not null, `summary` varchar(255) not null, `description` text not null, `includes` json not null, `image` varchar(255) null, `brief_fields` json not null, `is_active` tinyint(1) not null default '0', `is_featured` tinyint(1) not null default '0', `sort_order` smallint unsigned not null default '0', `created_at` timestamp null, `updated_at` timestamp null) default character set utf8mb4 collate 'utf8mb4_unicode_ci';
alter table `products` add unique `products_slug_unique`(`slug`);
create table `product_options` (`id` bigint unsigned not null auto_increment primary key, `product_id` bigint unsigned not null, `name` varchar(255) not null, `revisions` varchar(255) not null, `delivery_time` varchar(255) not null, `price` decimal(10, 2) not null, `sort_order` smallint unsigned not null default '0', `created_at` timestamp null, `updated_at` timestamp null) default character set utf8mb4 collate 'utf8mb4_unicode_ci';
alter table `product_options` add constraint `product_options_product_id_foreign` foreign key (`product_id`) references `products` (`id`) on delete cascade;

-- 2026_12_18_000002_add_shop_items_to_orders
alter table `order_items` modify `item_type` varchar(20) not null;
alter table `order_items` add `quantity` tinyint unsigned not null default '1' after `item_id`;
alter table `orders` add `delivery_method` varchar(10) null after `notes`;

-- 2026_12_19_000001_create_discount_codes
create table `discount_codes` (`id` bigint unsigned not null auto_increment primary key, `code` varchar(40) not null, `type` varchar(10) not null, `value` decimal(10, 2) not null, `applies_to` varchar(10) not null default 'all', `min_order` decimal(10, 2) null, `starts_at` timestamp null, `ends_at` timestamp null, `max_uses` int unsigned not null default '0', `used_count` int unsigned not null default '0', `is_active` tinyint(1) not null default '0', `created_at` timestamp null, `updated_at` timestamp null) default character set utf8mb4 collate 'utf8mb4_unicode_ci';
alter table `discount_codes` add unique `discount_codes_code_unique`(`code`);
alter table `orders` add `discount_code` varchar(40) null after `amount`;
alter table `orders` add `discount_amount` decimal(10, 2) not null default '0' after `discount_code`;

-- 2026_12_19_000002_create_order_files
create table `order_files` (`id` bigint unsigned not null auto_increment primary key, `order_id` bigint unsigned not null, `kind` varchar(10) not null, `path` varchar(255) not null, `original_name` varchar(255) not null, `size` int unsigned not null, `mime` varchar(100) not null, `user_id` bigint unsigned null, `created_at` timestamp null) default character set utf8mb4 collate 'utf8mb4_unicode_ci';
alter table `order_files` add constraint `order_files_order_id_foreign` foreign key (`order_id`) references `orders` (`id`) on delete cascade;
alter table `order_files` add constraint `order_files_user_id_foreign` foreign key (`user_id`) references `users` (`id`) on delete set null;
alter table `orders` add `delivered_at` timestamp null after `paid_at`;

-- Starter products (edit them later in Admin → Shop → Products)
INSERT INTO `products` VALUES (1,'logo-design','Logo design','Logo & brand','A distinctive logo for your business, ready for web and print.','We sketch ideas from your brief, refine the one you like best and hand over every file you need.\n\nYou can send us a sketch, your old logo or any idea you have after payment.','[\"Initial concepts based on your brief\",\"Full-colour, black and white versions\",\"PNG, SVG and PDF files\",\"Full ownership of the final design\"]',NULL,'[{\"label\":\"Company name\",\"kind\":\"text\",\"required\":true},{\"label\":\"Tagline\",\"kind\":\"text\",\"required\":false},{\"label\":\"Colours you like\",\"kind\":\"colours\",\"required\":false},{\"label\":\"Style and ideas\",\"kind\":\"textarea\",\"required\":false},{\"label\":\"You can upload a sketch, your old logo or an idea after payment.\",\"kind\":\"upload_note\",\"required\":false}]',1,1,1,'2026-12-18 13:09:53','2026-12-18 13:09:53');
INSERT INTO `products` VALUES (2,'business-card-design','Business card design','Print','A print-ready business card that matches your brand.','Front and back designs with your details, set up for any printer.','[\"Front and back design\",\"Print-ready PDF with bleed\",\"Editable source file\"]',NULL,'[{\"label\":\"Name\",\"kind\":\"text\",\"required\":true},{\"label\":\"Job title\",\"kind\":\"text\",\"required\":false},{\"label\":\"Phone\",\"kind\":\"text\",\"required\":false},{\"label\":\"Email\",\"kind\":\"text\",\"required\":true},{\"label\":\"Website\",\"kind\":\"text\",\"required\":false},{\"label\":\"Address\",\"kind\":\"textarea\",\"required\":false},{\"label\":\"Text for the back\",\"kind\":\"textarea\",\"required\":false}]',1,1,2,'2026-12-18 13:09:54','2026-12-18 13:09:54');
INSERT INTO `products` VALUES (3,'letterhead-design','Letterhead design','Print','A branded letterhead for letters, quotes and invoices.','A clean letterhead with your logo and details, as a print-ready PDF and an editable Word template.','[\"Print-ready PDF\",\"Editable Word template\",\"Matching continuation page\"]',NULL,'[{\"label\":\"Company name\",\"kind\":\"text\",\"required\":true},{\"label\":\"Address\",\"kind\":\"textarea\",\"required\":true},{\"label\":\"Phone\",\"kind\":\"text\",\"required\":false},{\"label\":\"Email\",\"kind\":\"text\",\"required\":false},{\"label\":\"Website\",\"kind\":\"text\",\"required\":false},{\"label\":\"Company registration \\/ VAT number line\",\"kind\":\"text\",\"required\":false}]',1,0,3,'2026-12-18 13:09:54','2026-12-18 13:09:54');
INSERT INTO `products` VALUES (4,'email-signature-design','Email signature design','Digital','A professional HTML email signature that works in Gmail and Outlook.','A signature with your photo or logo, contact details and social links, with simple install steps.','[\"HTML signature\",\"Works in Gmail, Outlook and Apple Mail\",\"Install guide\"]',NULL,'[{\"label\":\"Name\",\"kind\":\"text\",\"required\":true},{\"label\":\"Job title\",\"kind\":\"text\",\"required\":false},{\"label\":\"Phone\",\"kind\":\"text\",\"required\":false},{\"label\":\"Email\",\"kind\":\"text\",\"required\":true},{\"label\":\"Website\",\"kind\":\"text\",\"required\":false},{\"label\":\"Social links\",\"kind\":\"textarea\",\"required\":false},{\"label\":\"Banner text\",\"kind\":\"text\",\"required\":false}]',1,0,4,'2026-12-18 13:09:54','2026-12-18 13:09:54');
INSERT INTO `product_options` VALUES (1,1,'3 revisions','3','3 – 5 days',40.00,1,'2026-12-18 13:09:54','2026-12-18 13:09:54');
INSERT INTO `product_options` VALUES (2,1,'5 revisions','5','5 – 7 days',50.00,2,'2026-12-18 13:09:54','2026-12-18 13:09:54');
INSERT INTO `product_options` VALUES (3,2,'Single-sided','2','2 – 3 days',25.00,1,'2026-12-18 13:09:54','2026-12-18 13:09:54');
INSERT INTO `product_options` VALUES (4,2,'Double-sided','3','3 – 4 days',35.00,2,'2026-12-18 13:09:54','2026-12-18 13:09:54');
INSERT INTO `product_options` VALUES (5,3,'Standard','2','2 – 3 days',30.00,1,'2026-12-18 13:09:54','2026-12-18 13:09:54');
INSERT INTO `product_options` VALUES (6,4,'One person','2','1 – 2 days',20.00,1,'2026-12-18 13:09:54','2026-12-18 13:09:54');
INSERT INTO `product_options` VALUES (7,4,'Up to 5 people','2','2 – 3 days',45.00,2,'2026-12-18 13:09:54','2026-12-18 13:09:54');

-- Mark the migrations as run, so a later "php artisan migrate" skips them.
INSERT INTO `migrations` (`migration`, `batch`) SELECT m.name, (SELECT COALESCE(MAX(batch), 0) + 1 FROM `migrations`) FROM (
  SELECT '2026_12_18_000001_create_shop_tables' AS name UNION ALL SELECT '2026_12_18_000002_add_shop_items_to_orders'
  UNION ALL SELECT '2026_12_19_000001_create_discount_codes' UNION ALL SELECT '2026_12_19_000002_create_order_files'
) m;
