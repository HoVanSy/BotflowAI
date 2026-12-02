CREATE TABLE "chatbot_api_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"chatbot_id" uuid NOT NULL,
	"created_by" uuid,
	"name" varchar(100) NOT NULL,
	"key_prefix" varchar(32) NOT NULL,
	"key_hash" varchar(64) NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chatbot_api_keys_key_hash_unique" UNIQUE("key_hash")
);
--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "source_url" varchar(2048);--> statement-breakpoint
ALTER TABLE "chatbot_api_keys" ADD CONSTRAINT "chatbot_api_keys_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chatbot_api_keys" ADD CONSTRAINT "chatbot_api_keys_chatbot_id_chatbots_id_fk" FOREIGN KEY ("chatbot_id") REFERENCES "public"."chatbots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chatbot_api_keys" ADD CONSTRAINT "chatbot_api_keys_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_chatbot_api_keys_workspace" ON "chatbot_api_keys" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_chatbot_api_keys_chatbot" ON "chatbot_api_keys" USING btree ("chatbot_id");