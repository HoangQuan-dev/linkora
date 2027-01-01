
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_usage": {
                  Row: {
                    "day": string,"input_tokens": number,"kind": string,"output_tokens": number,"page_id": string,"requests": number
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"input_tokens": number,"kind": string,"output_tokens": number,"page_id": string,"requests": number
                  }
                  Update: {
                    "day"?: string,"input_tokens"?: number,"kind"?: string,"output_tokens"?: number,"page_id"?: string,"requests"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_usage_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    }
                  ]
                },"blocks": {
                  Row: {
                    "content": NonNullable<Json>,"id": string,"is_visible": boolean,"page_id": string,"position": number,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": NonNullable<Json>,"id": string,"is_visible": boolean,"page_id": string,"position": number,"type": string
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"id"?: string,"is_visible"?: boolean,"page_id"?: string,"position"?: number,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocks_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    }
                  ]
                },"chat_usage": {
                  Row: {
                    "day": string,"page_id": string,"turns": number,"visitor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"page_id": string,"turns": number,"visitor_id": string
                  }
                  Update: {
                    "day"?: string,"page_id"?: string,"turns"?: number,"visitor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "chat_usage_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    }
                  ]
                },"conversations": {
                  Row: {
                    "busy_until": string | null,"created_at": string,"id": string,"page_id": string,"updated_at": string,"visitor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "busy_until"?: string | null,"created_at"?: string,"id"?: string,"page_id": string,"updated_at"?: string,"visitor_id": string
                  }
                  Update: {
                    "busy_until"?: string | null,"created_at"?: string,"id"?: string,"page_id"?: string,"updated_at"?: string,"visitor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    }
                  ]
                },"draft_usage": {
                  Row: {
                    "commands": number,"day": string,"page_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "commands": number,"day": string,"page_id": string
                  }
                  Update: {
                    "commands"?: number,"day"?: string,"page_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "draft_usage_page_id_fkey"
      columns: ["page_id"]
isOneToOne: true
      referencedRelation: "pages"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "block_id": string | null,"created_at": string,"id": number,"page_id": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "block_id"?: string | null,"created_at"?: string,"id"?: never,"page_id": string,"type": string
                  }
                  Update: {
                    "block_id"?: string | null,"created_at"?: string,"id"?: never,"page_id"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    }
                  ]
                },"invites": {
                  Row: {
                    "created_at": string,"email": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string
                  }
                  Relationships: [
                    
                  ]
                },"knowledge_chunks": {
                  Row: {
                    "block_id": string | null,"content": string,"embedding": string | null,"file_id": string | null,"id": number,"page_id": string,"page_number": number | null,"source_title": string,"words": unknown
                  }
                  ComputedFields: never
                  Insert: {
                    "block_id"?: string | null,"content": string,"embedding"?: string | null,"file_id"?: string | null,"id"?: never,"page_id": string,"page_number"?: number | null,"source_title": string,"words": unknown
                  }
                  Update: {
                    "block_id"?: string | null,"content"?: string,"embedding"?: string | null,"file_id"?: string | null,"id"?: never,"page_id"?: string,"page_number"?: number | null,"source_title"?: string,"words"?: unknown
                  }
                  Relationships: [
                    {
      foreignKeyName: "knowledge_chunks_file_id_fkey"
      columns: ["file_id"]
isOneToOne: false
      referencedRelation: "knowledge_files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "knowledge_chunks_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    }
                  ]
                },"knowledge_files": {
                  Row: {
                    "created_at": string,"error": string | null,"id": string,"name": string,"page_id": string,"path": string,"slot": number,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"error"?: string | null,"id"?: string,"name": string,"page_id": string,"path": string,"slot": number,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"error"?: string | null,"id"?: string,"name"?: string,"page_id"?: string,"path"?: string,"slot"?: number,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "knowledge_files_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    }
                  ]
                },"knowledge_indexes": {
                  Row: {
                    "page_id": string,"run_id": string,"status": string,"updated_at": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "page_id": string,"run_id": string,"status": string,"updated_at"?: string,"version_id": string
                  }
                  Update: {
                    "page_id"?: string,"run_id"?: string,"status"?: string,"updated_at"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "knowledge_indexes_page_id_fkey"
      columns: ["page_id"]
isOneToOne: true
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "knowledge_indexes_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "page_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "answers": NonNullable<Json>,"confirmation_id": string,"consented_at": string,"contact": string,"conversation_id": string | null,"email_attempts": number,"email_tried_at": string | null,"emailed_at": string | null,"id": string,"name": string | null,"page_id": string,"shared_from": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answers": NonNullable<Json>,"confirmation_id": string,"consented_at"?: string,"contact": string,"conversation_id"?: string | null,"email_attempts"?: number,"email_tried_at"?: string | null,"emailed_at"?: string | null,"id"?: string,"name"?: string | null,"page_id": string,"shared_from"?: string,"status"?: string
                  }
                  Update: {
                    "answers"?: NonNullable<Json>,"confirmation_id"?: string,"consented_at"?: string,"contact"?: string,"conversation_id"?: string | null,"email_attempts"?: number,"email_tried_at"?: string | null,"emailed_at"?: string | null,"id"?: string,"name"?: string | null,"page_id"?: string,"shared_from"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "leads_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "content": string,"conversation_id": string,"created_at": string,"id": number,"input_tokens": number | null,"kind": string | null,"model": string | null,"output_tokens": number | null,"role": string,"sources": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"conversation_id": string,"created_at"?: string,"id"?: never,"input_tokens"?: number | null,"kind"?: string | null,"model"?: string | null,"output_tokens"?: number | null,"role": string,"sources"?: NonNullable<Json>
                  }
                  Update: {
                    "content"?: string,"conversation_id"?: string,"created_at"?: string,"id"?: never,"input_tokens"?: number | null,"kind"?: string | null,"model"?: string | null,"output_tokens"?: number | null,"role"?: string,"sources"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    }
                  ]
                },"operators": {
                  Row: {
                    "user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "user_id": string
                  }
                  Update: {
                    "user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "operators_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"page_reports": {
                  Row: {
                    "created_at": string,"details": string,"id": number,"page_id": string,"reason": string,"resolved_at": string | null,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"details": string,"id"?: never,"page_id": string,"reason": string,"resolved_at"?: string | null,"version_id": string
                  }
                  Update: {
                    "created_at"?: string,"details"?: string,"id"?: never,"page_id"?: string,"reason"?: string,"resolved_at"?: string | null,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "page_reports_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "page_reports_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "page_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"page_versions": {
                  Row: {
                    "id": string,"page_id": string,"published_at": string,"snapshot": NonNullable<Json>,"version_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"page_id": string,"published_at"?: string,"snapshot": NonNullable<Json>,"version_number": number
                  }
                  Update: {
                    "id"?: string,"page_id"?: string,"published_at"?: string,"snapshot"?: NonNullable<Json>,"version_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "page_versions_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    }
                  ]
                },"pages": {
                  Row: {
                    "avatar_url": string,"bio": string,"created_at": string,"hidden_at": string | null,"hidden_reason": string | null,"id": string,"last_editor_id": string | null,"legacy_profile_id": string | null,"owner_id": string,"published_revision": number | null,"published_version_id": string | null,"revision": number,"theme": NonNullable<Json>,"title": string,"updated_at": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string,"bio"?: string,"created_at"?: string,"hidden_at"?: string | null,"hidden_reason"?: string | null,"id"?: string,"last_editor_id"?: string | null,"legacy_profile_id"?: string | null,"owner_id": string,"published_revision"?: number | null,"published_version_id"?: string | null,"revision"?: number,"theme": NonNullable<Json>,"title": string,"updated_at"?: string,"username"?: string | null
                  }
                  Update: {
                    "avatar_url"?: string,"bio"?: string,"created_at"?: string,"hidden_at"?: string | null,"hidden_reason"?: string | null,"id"?: string,"last_editor_id"?: string | null,"legacy_profile_id"?: string | null,"owner_id"?: string,"published_revision"?: number | null,"published_version_id"?: string | null,"revision"?: number,"theme"?: NonNullable<Json>,"title"?: string,"updated_at"?: string,"username"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pages_id_published_version_id_fkey"
      columns: ["id","published_version_id"]
isOneToOne: false
      referencedRelation: "page_versions"
      referencedColumns: ["page_id","id"]
    },{
      foreignKeyName: "pages_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: true
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"users": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"email": string,"full_name": string | null,"id": string,"subscription_status": string,"subscription_tier": string,"updated_at": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"email": string,"full_name"?: string | null,"id": string,"subscription_status"?: string,"subscription_tier"?: string,"updated_at"?: string,"username"?: string | null
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"email"?: string,"full_name"?: string | null,"id"?: string,"subscription_status"?: string,"subscription_tier"?: string,"updated_at"?: string,"username"?: string | null
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_ai_usage":
{ Args: { "p_days": number }; Returns: Json
                           },
"admin_get_page":
{ Args: { "p_page_id": string }; Returns: Json
                           },
"admin_list_invites":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_list_pages":
{ Args: { "p_offset": number,"p_only": string,"p_search": string }; Returns: Json
                           },
"admin_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_resolve_reports":
{ Args: { "p_page_id": string }; Returns: undefined
                           },
"admin_set_page_hidden":
{ Args: { "p_page_id": string,"p_reason": string }; Returns: undefined
                           },
"claim_lead_emails":
{ Args: Record<PropertyKey, never>; Returns: {
              "email": string,"lead_ids": (string)[],"new_leads": number,"page_id": string,"title": string
            }[]
                           },
"delete_lead":
{ Args: { "p_lead_id": string }; Returns: undefined
                           },
"delete_old_chats":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"get_page_stats":
{ Args: { "p_days": number,"p_page_id": string,"p_timezone": string }; Returns: Json
                           },
"get_published_page":
{ Args: { "p_username": string }; Returns: Json
                           },
"get_username_by_legacy_id":
{ Args: { "p_legacy_id": string }; Returns: string
                           },
"is_operator":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"only_invited":
{ Args: { "event": Json }; Returns: Json
                           },
"publish_page":
{ Args: { "p_expected_revision": number,"p_page_id": string }; Returns: number
                           },
"record_event":
{ Args: { "p_block_id"?: string,"p_type": string,"p_username": string }; Returns: boolean
                           },
"report_page":
{ Args: { "p_details": string,"p_reason": string,"p_username": string }; Returns: boolean
                           },
"save_draft":
{ Args: { "p_draft": Json,"p_editor_id"?: string,"p_expected_revision": number,"p_page_id": string }; Returns: number
                           },
"take_draft_command":
{ Args: { "p_page_id": string }; Returns: boolean
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
