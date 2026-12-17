CREATE TABLE `account` (
	`id` varchar(191) NOT NULL,
	`accountId` text NOT NULL,
	`providerId` text NOT NULL,
	`userId` varchar(191) NOT NULL,
	`accessToken` text,
	`refreshToken` text,
	`idToken` text,
	`accessTokenExpiresAt` datetime(3),
	`refreshTokenExpiresAt` datetime(3),
	`scope` text,
	`password` text,
	`createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updatedAt` datetime(3) NOT NULL,
	CONSTRAINT `account_id` PRIMARY KEY(`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `DailyUsage` (
	`userId` varchar(191) NOT NULL,
	`day` varchar(10) NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	CONSTRAINT `DailyUsage_userId_day_pk` PRIMARY KEY(`userId`,`day`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `UploadImage` (
	`id` varchar(191) NOT NULL,
	`uploadId` varchar(36) NOT NULL,
	`kind` enum('original','result','thumbnail') NOT NULL,
	`mimeType` varchar(40) NOT NULL,
	`width` int NOT NULL,
	`height` int NOT NULL,
	`byteSize` int NOT NULL,
	`data` mediumblob NOT NULL,
	CONSTRAINT `UploadImage_id` PRIMARY KEY(`id`),
	CONSTRAINT `UploadImage_uploadId_kind_key` UNIQUE(`uploadId`,`kind`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `passkey` (
	`id` varchar(191) NOT NULL,
	`name` varchar(191),
	`publicKey` text NOT NULL,
	`userId` varchar(191) NOT NULL,
	`credentialID` varchar(512) NOT NULL,
	`counter` int NOT NULL,
	`deviceType` varchar(191) NOT NULL,
	`backedUp` boolean NOT NULL,
	`transports` text,
	`createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`aaguid` varchar(191),
	CONSTRAINT `passkey_id` PRIMARY KEY(`id`),
	CONSTRAINT `passkey_credentialID_key` UNIQUE(`credentialID`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `OutputResolution` (
	`id` varchar(191) NOT NULL,
	`userId` varchar(191) NOT NULL,
	`name` varchar(80) NOT NULL,
	`width` int NOT NULL,
	`height` int NOT NULL,
	`createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `OutputResolution_id` PRIMARY KEY(`id`),
	CONSTRAINT `OutputResolution_userId_width_height_key` UNIQUE(`userId`,`width`,`height`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `session` (
	`id` varchar(191) NOT NULL,
	`expiresAt` datetime(3) NOT NULL,
	`token` varchar(191) NOT NULL,
	`createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updatedAt` datetime(3) NOT NULL,
	`ipAddress` text,
	`userAgent` text,
	`userId` varchar(191) NOT NULL,
	CONSTRAINT `session_id` PRIMARY KEY(`id`),
	CONSTRAINT `session_token_key` UNIQUE(`token`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `Upload` (
	`id` varchar(36) NOT NULL,
	`userId` varchar(191) NOT NULL,
	`filename` varchar(255) NOT NULL,
	`status` enum('queued','processing','finished','failed') NOT NULL DEFAULT 'queued',
	`stage` varchar(40),
	`title` varchar(500),
	`author` varchar(500),
	`error` varchar(500),
	`metadataWarning` varchar(500),
	`attemptCount` int NOT NULL DEFAULT 0,
	`processingToken` varchar(36),
	`leaseExpiresAt` datetime(3),
	`createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updatedAt` datetime(3) NOT NULL,
	`finishedAt` datetime(3),
	`outputWidth` int,
	`outputHeight` int,
	CONSTRAINT `Upload_id` PRIMARY KEY(`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `user` (
	`id` varchar(191) NOT NULL,
	`name` text NOT NULL,
	`email` varchar(191) NOT NULL,
	`emailVerified` boolean NOT NULL DEFAULT false,
	`image` text,
	`createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updatedAt` datetime(3) NOT NULL,
	CONSTRAINT `user_id` PRIMARY KEY(`id`),
	CONSTRAINT `user_email_key` UNIQUE(`email`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `verification` (
	`id` varchar(191) NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expiresAt` datetime(3) NOT NULL,
	`createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updatedAt` datetime(3) NOT NULL,
	CONSTRAINT `verification_id` PRIMARY KEY(`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE INDEX `account_userId_idx` ON `account` (`userId`);--> statement-breakpoint
CREATE INDEX `passkey_userId_idx` ON `passkey` (`userId`);--> statement-breakpoint
CREATE INDEX `OutputResolution_userId_idx` ON `OutputResolution` (`userId`);--> statement-breakpoint
CREATE INDEX `session_userId_idx` ON `session` (`userId`);--> statement-breakpoint
CREATE INDEX `Upload_userId_createdAt_idx` ON `Upload` (`userId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `Upload_userId_status_leaseExpiresAt_idx` ON `Upload` (`userId`,`status`,`leaseExpiresAt`);--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`(191));--> statement-breakpoint
ALTER TABLE `account` ADD CONSTRAINT `account_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `DailyUsage` ADD CONSTRAINT `DailyUsage_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `UploadImage` ADD CONSTRAINT `UploadImage_uploadId_fkey` FOREIGN KEY (`uploadId`) REFERENCES `Upload`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `passkey` ADD CONSTRAINT `passkey_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `OutputResolution` ADD CONSTRAINT `OutputResolution_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `session` ADD CONSTRAINT `session_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `Upload` ADD CONSTRAINT `Upload_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE cascade;
