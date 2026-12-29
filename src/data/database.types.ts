
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "admin_activity": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"id": string,"summary": string,"target_id": string | null,"target_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"id"?: string,"summary": string,"target_id"?: string | null,"target_type": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"id"?: string,"summary"?: string,"target_id"?: string | null,"target_type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"admins": {
                  Row: {
                    "added_by": string | null,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "added_by"?: string | null,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"brands": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"normalized_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"normalized_name"?: never
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"normalized_name"?: never
                  }
                  Relationships: [
                    
                  ]
                },"catalog_submissions": {
                  Row: {
                    "barcode": string | null,"brand_name": string,"category": Database["public"]['Enums']["product_category"],"created_at": string,"id": string,"image_path": string | null,"name": string,"note": string | null,"page_image_urls": string[] | null,"personal_product_id": string,"photo_shared": boolean | null,"photo_from_shop": boolean,"product_id": string | null,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"source_url": string | null,"status": Database["public"]['Enums']["submission_status"],"user_id": string,"variant_id": string | null,"variant_label": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_name": string,"category": Database["public"]['Enums']["product_category"],"created_at"?: string,"id"?: string,"image_path"?: string | null,"name": string,"note"?: string | null,"personal_product_id": string,"photo_shared"?: boolean | null,"photo_from_shop"?: boolean,"product_id"?: string | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["submission_status"],"user_id": string,"variant_id"?: string | null,"variant_label"?: string | null
                  }
                  Update: {
                    "brand_name"?: string,"category"?: Database["public"]['Enums']["product_category"],"created_at"?: string,"id"?: string,"image_path"?: string | null,"name"?: string,"note"?: string | null,"personal_product_id"?: string,"photo_shared"?: boolean | null,"photo_from_shop"?: boolean,"product_id"?: string | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["submission_status"],"user_id"?: string,"variant_id"?: string | null,"variant_label"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "catalog_submissions_personal_product_id_fkey"
      columns: ["personal_product_id"]
isOneToOne: false
      referencedRelation: "personal_products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "catalog_submissions_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "catalog_submissions_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"collection_items": {
                  Row: {
                    "catalog_variant_id": string | null,"checked": boolean | null,"collection_id": string,"created_at": string,"desired_quantity": number | null,"id": string,"library_item_id": string | null,"note": string | null,"personal_product_id": string | null,"sort_order": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "catalog_variant_id"?: string | null,"checked"?: boolean | null,"collection_id": string,"created_at"?: string,"desired_quantity"?: number | null,"id"?: string,"library_item_id"?: string | null,"note"?: string | null,"personal_product_id"?: string | null,"sort_order"?: number,"user_id"?: string
                  }
                  Update: {
                    "catalog_variant_id"?: string | null,"checked"?: boolean | null,"collection_id"?: string,"created_at"?: string,"desired_quantity"?: number | null,"id"?: string,"library_item_id"?: string | null,"note"?: string | null,"personal_product_id"?: string | null,"sort_order"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "collection_items_catalog_variant_id_fkey"
      columns: ["catalog_variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collection_items_collection_id_fkey"
      columns: ["collection_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collection_items_library_item_id_fkey"
      columns: ["library_item_id"]
isOneToOne: false
      referencedRelation: "library_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collection_items_personal_product_id_fkey"
      columns: ["personal_product_id"]
isOneToOne: false
      referencedRelation: "personal_products"
      referencedColumns: ["id"]
    }
                  ]
                },"collections": {
                  Row: {
                    "cover_path": string | null,"created_at": string,"description": string | null,"id": string,"look": Database["public"]['Enums']["collection_look"],"name": string,"type": Database["public"]['Enums']["collection_type"],"updated_at": string,"user_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_path"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"look"?: Database["public"]['Enums']["collection_look"],"name": string,"type": Database["public"]['Enums']["collection_type"],"updated_at"?: string,"user_id"?: string,"version"?: number
                  }
                  Update: {
                    "cover_path"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"look"?: Database["public"]['Enums']["collection_look"],"name"?: string,"type"?: Database["public"]['Enums']["collection_type"],"updated_at"?: string,"user_id"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"journal_entries": {
                  Row: {
                    "at_time": string,"created_at": string,"day": string,"id": string,"note": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at_time": string,"created_at"?: string,"day": string,"id"?: string,"note"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "at_time"?: string,"created_at"?: string,"day"?: string,"id"?: string,"note"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"journal_files_to_delete": {
                  Row: {
                    "created_at": string,"path": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"path": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"path"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"journal_media": {
                  Row: {
                    "duration_ms": number | null,"entry_id": string,"height": number | null,"id": string,"kind": string,"path": string,"sort_order": number,"user_id": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "duration_ms"?: number | null,"entry_id": string,"height"?: number | null,"id"?: string,"kind"?: string,"path": string,"sort_order": number,"user_id": string,"width"?: number | null
                  }
                  Update: {
                    "duration_ms"?: number | null,"entry_id"?: string,"height"?: number | null,"id"?: string,"kind"?: string,"path"?: string,"sort_order"?: number,"user_id"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_media_entry_id_user_id_fkey"
      columns: ["entry_id","user_id"]
isOneToOne: false
      referencedRelation: "journal_entries"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"journal_pins": {
                  Row: {
                    "entry_id": string,"media_id": string,"media_kind": string,"product_id": string,"user_id": string,"x": number,"y": number
                  }
                  ComputedFields: never
                  Insert: {
                    "entry_id": string,"media_id": string,"media_kind"?: string,"product_id": string,"user_id": string,"x": number,"y": number
                  }
                  Update: {
                    "entry_id"?: string,"media_id"?: string,"media_kind"?: string,"product_id"?: string,"user_id"?: string,"x"?: number,"y"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_pins_product_id_entry_id_user_id_fkey"
      columns: ["product_id","entry_id","user_id"]
isOneToOne: false
      referencedRelation: "journal_products"
      referencedColumns: ["id","entry_id","user_id"]
    },{
      foreignKeyName: "journal_pins_media_id_entry_id_user_id_media_kind_fkey"
      columns: ["media_id","entry_id","user_id","media_kind"]
isOneToOne: false
      referencedRelation: "journal_media"
      referencedColumns: ["id","entry_id","user_id","kind"]
    }
                  ]
                },"journal_products": {
                  Row: {
                    "entry_id": string,"id": string,"kept_brand": string | null,"kept_category": Database["public"]['Enums']["product_category"] | null,"kept_name": string | null,"library_item_id": string | null,"sort_order": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "entry_id": string,"id"?: string,"kept_brand"?: string | null,"kept_category"?: Database["public"]['Enums']["product_category"] | null,"kept_name"?: string | null,"library_item_id"?: string | null,"sort_order": number,"user_id": string
                  }
                  Update: {
                    "entry_id"?: string,"id"?: string,"kept_brand"?: string | null,"kept_category"?: Database["public"]['Enums']["product_category"] | null,"kept_name"?: string | null,"library_item_id"?: string | null,"sort_order"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_products_entry_id_user_id_fkey"
      columns: ["entry_id","user_id"]
isOneToOne: false
      referencedRelation: "journal_entries"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "journal_products_library_item_id_fkey"
      columns: ["library_item_id"]
isOneToOne: false
      referencedRelation: "library_items"
      referencedColumns: ["id"]
    }
                  ]
                },"library_items": {
                  Row: {
                    "archive_note": string | null,"archive_reason": string | null,"on_list": boolean,"times_used_up": number,"moved_in_at": string,"listed_at": string | null,"archived_at": string | null,"catalog_variant_id": string | null,"lent_to": string | null,"remind_on": string | null,"created_at": string,"finished_at": string | null,"id": string,"lasts_months": number | null,"pack_expires_on": string | null,"keep_own_photo": boolean,"show_polaroid": boolean,"notes": string | null,"opened_on": string | null,"ownership_status": Database["public"]['Enums']["ownership_status"],"personal_product_id": string | null,"photo_path": string | null,"position": number | null,"rating": number | null,"repurchase_intent": Database["public"]['Enums']["repurchase_intent"] | null,"updated_at": string,"usage_status": Database["public"]['Enums']["usage_status"] | null,"user_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archive_note"?: string | null,"archive_reason"?: string | null,"on_list"?: boolean,"times_used_up"?: number,"moved_in_at"?: string,"listed_at"?: string | null,"archived_at"?: string | null,"catalog_variant_id"?: string | null,"lent_to"?: string | null,"remind_on"?: string | null,"created_at"?: string,"finished_at"?: string | null,"id"?: string,"lasts_months"?: number | null,"pack_expires_on"?: string | null,"keep_own_photo"?: boolean,"show_polaroid"?: boolean,"notes"?: string | null,"opened_on"?: string | null,"ownership_status": Database["public"]['Enums']["ownership_status"],"personal_product_id"?: string | null,"photo_path"?: string | null,"position"?: number | null,"rating"?: number | null,"repurchase_intent"?: Database["public"]['Enums']["repurchase_intent"] | null,"updated_at"?: string,"usage_status"?: Database["public"]['Enums']["usage_status"] | null,"user_id"?: string,"version"?: number
                  }
                  Update: {
                    "archive_note"?: string | null,"archive_reason"?: string | null,"on_list"?: boolean,"times_used_up"?: number,"moved_in_at"?: string,"listed_at"?: string | null,"archived_at"?: string | null,"catalog_variant_id"?: string | null,"lent_to"?: string | null,"remind_on"?: string | null,"created_at"?: string,"finished_at"?: string | null,"id"?: string,"lasts_months"?: number | null,"pack_expires_on"?: string | null,"keep_own_photo"?: boolean,"show_polaroid"?: boolean,"notes"?: string | null,"opened_on"?: string | null,"ownership_status"?: Database["public"]['Enums']["ownership_status"],"personal_product_id"?: string | null,"photo_path"?: string | null,"position"?: number | null,"rating"?: number | null,"repurchase_intent"?: Database["public"]['Enums']["repurchase_intent"] | null,"updated_at"?: string,"usage_status"?: Database["public"]['Enums']["usage_status"] | null,"user_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_items_catalog_variant_id_fkey"
      columns: ["catalog_variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_items_personal_product_id_fkey"
      columns: ["personal_product_id"]
isOneToOne: false
      referencedRelation: "personal_products"
      referencedColumns: ["id"]
    }
                  ]
                },"personal_products": {
                  Row: {
                    "brand_name": string,"category": Database["public"]['Enums']["product_category"],"created_at": string,"id": string,"image_from_shop": boolean,"image_path": string | null,"linked_variant_id": string | null,"name": string,"shade_name": string | null,"size_label": string | null,"source_url": string | null,"updated_at": string,"user_id": string,"variant_label": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_name": string,"category": Database["public"]['Enums']["product_category"],"created_at"?: string,"id"?: string,"image_from_shop"?: boolean,"image_path"?: string | null,"linked_variant_id"?: string | null,"name": string,"shade_name"?: string | null,"size_label"?: string | null,"source_url"?: string | null,"updated_at"?: string,"user_id"?: string,"variant_label"?: string | null,"version"?: number
                  }
                  Update: {
                    "brand_name"?: string,"category"?: Database["public"]['Enums']["product_category"],"created_at"?: string,"id"?: string,"image_from_shop"?: boolean,"image_path"?: string | null,"linked_variant_id"?: string | null,"name"?: string,"shade_name"?: string | null,"size_label"?: string | null,"source_url"?: string | null,"updated_at"?: string,"user_id"?: string,"variant_label"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "personal_products_linked_variant_id_fkey"
      columns: ["linked_variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"product_events": {
                  Row: {
                    "event_type": Database["public"]['Enums']["product_event_type"],"from_status": Database["public"]['Enums']["ownership_status"] | null,"id": string,"library_item_id": string,"metadata": NonNullable<Json>,"occurred_at": string,"to_status": Database["public"]['Enums']["ownership_status"] | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_type": Database["public"]['Enums']["product_event_type"],"from_status"?: Database["public"]['Enums']["ownership_status"] | null,"id"?: string,"library_item_id": string,"metadata"?: NonNullable<Json>,"occurred_at"?: string,"to_status"?: Database["public"]['Enums']["ownership_status"] | null,"user_id": string
                  }
                  Update: {
                    "event_type"?: Database["public"]['Enums']["product_event_type"],"from_status"?: Database["public"]['Enums']["ownership_status"] | null,"id"?: string,"library_item_id"?: string,"metadata"?: NonNullable<Json>,"occurred_at"?: string,"to_status"?: Database["public"]['Enums']["ownership_status"] | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_events_library_item_id_fkey"
      columns: ["library_item_id"]
isOneToOne: false
      referencedRelation: "library_items"
      referencedColumns: ["id"]
    }
                  ]
                },"product_links": {
                  Row: {
                    "created_at": string,"id": string,"product_id": string,"shop": string,"sort_order": number,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"product_id": string,"shop": string,"sort_order"?: number,"url": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"product_id"?: string,"shop"?: string,"sort_order"?: number,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_links_product_id_fkey"
      columns: ["product_id"]
      isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_reviews": {
                  Row: {
                    "body": string | null,"created_at": string,"id": string,"product_id": string,"rating": number,"updated_at": string,"user_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"product_id": string,"rating": number,"updated_at"?: string,"user_id"?: string,"version"?: number
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"product_id"?: string,"rating"?: number,"updated_at"?: string,"user_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_reviews_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_variants": {
                  Row: {
                    "barcode": string | null,"created_at": string,"id": string,"image_url": string | null,"is_default": boolean,"label": string | null,"product_id": string,"shade_name": string | null,"size_label": string | null,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "barcode"?: string | null,"created_at"?: string,"id"?: string,"image_url"?: string | null,"is_default"?: boolean,"label"?: string | null,"product_id": string,"shade_name"?: string | null,"size_label"?: string | null,"sort_order"?: number
                  }
                  Update: {
                    "barcode"?: string | null,"created_at"?: string,"id"?: string,"image_url"?: string | null,"is_default"?: boolean,"label"?: string | null,"product_id"?: string,"shade_name"?: string | null,"size_label"?: string | null,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "brand_id": string,"catalog_status": Database["public"]['Enums']["catalog_status"],"category": Database["public"]['Enums']["product_category"],"created_at": string,"description": string | null,"id": string,"image_url": string | null,"image_credit": string | null,"image_needs_review": boolean,"is_public": boolean,"published_at": string | null,"kept_private_at": string | null,"kept_private_note": string | null,"kept_private_owners": number | null,"kept_private_name": string | null,"kept_private_had_photo": boolean | null,"source_url": string | null,"name": string,"search_text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"catalog_status"?: Database["public"]['Enums']["catalog_status"],"category": Database["public"]['Enums']["product_category"],"created_at"?: string,"description"?: string | null,"id"?: string,"image_url"?: string | null,"image_credit"?: string | null,"image_needs_review"?: boolean,"is_public"?: boolean,"published_at"?: string | null,"kept_private_at"?: string | null,"kept_private_note"?: string | null,"kept_private_owners"?: number | null,"kept_private_name"?: string | null,"kept_private_had_photo"?: boolean | null,"source_url"?: string | null,"name": string,"search_text"?: string
                  }
                  Update: {
                    "brand_id"?: string,"catalog_status"?: Database["public"]['Enums']["catalog_status"],"category"?: Database["public"]['Enums']["product_category"],"created_at"?: string,"description"?: string | null,"id"?: string,"image_url"?: string | null,"is_public"?: boolean,"published_at"?: string | null,"name"?: string,"search_text"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string | null,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string | null,"id": string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string | null,"id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_journal_entry":
{ Args: { "p_day": string,"p_library_item_ids": (string)[],"p_photos": Json,"p_time": string }; Returns: string
                           },
"add_journal_photos":
{ Args: { "p_entry_id": string,"p_photos": Json }; Returns: undefined
                           },
"move_journal_product":
{ Args: { "p_from": string,"p_to": string }; Returns: undefined
                           },
"remove_journal_photo":
{ Args: { "p_entry_id": string,"p_media_id": string }; Returns: undefined
                           },
"set_journal_pin":
{ Args: { "p_media_id": string,"p_product_id": string,"p_x": number,"p_y": number }; Returns: undefined
                           },
"set_journal_products":
{ Args: { "p_entry_id": string,"p_library_item_ids": (string)[] }; Returns: undefined
                           },
            "add_variant_to_library":
{ Args: { "p_notes"?: string,"p_status": Database["public"]['Enums']["ownership_status"],"p_usage"?: Database["public"]['Enums']["usage_status"],"p_variant_id": string,"p_finished_at"?: string }; Returns: {
              "created": boolean,"library_item_id": string
            }[]
                           },
"admin_approve_submission":
{ Args: { "p_brand_name": string,"p_category": Database["public"]['Enums']["product_category"],"p_description"?: string,"p_id": string,"p_name": string,"p_variant_kind"?: string,"p_variant_label"?: string }; Returns: string
                           },
"admin_clear_product_image":
{ Args: { "p_id": string }; Returns: undefined
                           },
"admin_delete_brand":
{ Args: { "p_id": string }; Returns: undefined
                           },
"admin_delete_review":
{ Args: { "p_id": string }; Returns: undefined
                           },
"admin_delete_variant":
{ Args: { "p_id": string }; Returns: undefined
                           },
"admin_get_product":
{ Args: { "p_id": string }; Returns: Json
                           },
"admin_get_submission":
{ Args: { "p_id": string }; Returns: Json
                           },
"admin_get_user":
{ Args: { "p_id": string }; Returns: Json
                           },
"admin_link_submission":
{ Args: { "p_id": string,"p_variant_id": string }; Returns: string
                           },
"admin_list_activity":
{ Args: { "p_limit"?: number,"p_offset"?: number }; Returns: Json
                           },
"admin_list_brands":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_list_products":
{ Args: { "p_category"?: Database["public"]['Enums']["product_category"],"p_limit"?: number,"p_offset"?: number,"p_query"?: string,"p_status"?: Database["public"]['Enums']["catalog_status"] }; Returns: Json
                           },
"admin_list_reviews":
{ Args: { "p_limit"?: number,"p_offset"?: number }; Returns: {
              "body": string,"id": string,"product_id": string,"product_name": string,"rating": number,"updated_at": string
            }[]
                           },
"admin_list_submissions":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_status"?: Database["public"]['Enums']["submission_status"] }; Returns: Json
                           },
"admin_list_users":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query"?: string }; Returns: Json
                           },
"admin_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_record_user_action":
{ Args: { "p_action": string,"p_user_id": string }; Returns: undefined
                           },
"admin_reject_submission":
{ Args: { "p_id": string,"p_note"?: string }; Returns: undefined
                           },
"admin_save_brand":
{ Args: { "p_id": string,"p_name": string }; Returns: string
                           },
"admin_save_product":
{ Args: { "p_brand_name": string,"p_category": Database["public"]['Enums']["product_category"],"p_default_variant"?: boolean,"p_description"?: string,"p_id": string,"p_image_url"?: string,"p_name": string }; Returns: string
                           },
"admin_save_variant":
{ Args: { "p_barcode"?: string,"p_id": string,"p_kind"?: string,"p_label": string,"p_product_id": string }; Returns: string
                           },
"admin_set_admin":
{ Args: { "p_is_admin": boolean,"p_user_id": string }; Returns: undefined
                           },
"admin_set_product_status":
{ Args: { "p_id": string,"p_status": Database["public"]['Enums']["catalog_status"] }; Returns: undefined
                           },
"assert_admin":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"claim_link_lookup":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"claim_collection_version":
{ Args: { "p_collection_id": string,"p_expected_version": number }; Returns: {
              "cover_path": string | null,
"created_at": string,
"description": string | null,
"id": string,
"look": Database["public"]['Enums']["collection_look"],
"name": string,
"type": Database["public"]['Enums']["collection_type"],
"updated_at": string,
"user_id": string,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "collections"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_personal_product":
{ Args: { "p_brand_name": string,"p_category": Database["public"]['Enums']["product_category"],"p_image_path"?: string,"p_name": string,"p_notes"?: string,"p_image_from_shop"?: boolean,"p_source_url"?: string,"p_status": Database["public"]['Enums']["ownership_status"],"p_variant_label"?: string,"p_shade_name"?: string,"p_size_label"?: string,"p_finished_at"?: string }; Returns: string
                           },
"ensure_brand":
{ Args: { "p_name": string }; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"lock_pending_submission":
{ Args: { "p_id": string }; Returns: {
              "brand_name": string,
"category": Database["public"]['Enums']["product_category"],
"created_at": string,
"id": string,
"image_path": string | null,
"name": string,
"note": string | null,
"personal_product_id": string,
"product_id": string | null,
"review_note": string | null,
"reviewed_at": string | null,
"reviewed_by": string | null,
"status": Database["public"]['Enums']["submission_status"],
"user_id": string,
"variant_id": string | null,
"variant_label": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "catalog_submissions"
        isOneToOne: true
        isSetofReturn: false
      } },
"log_purchase_event":
{ Args: { "p_library_item_id": string,"p_shopping_item_id": string }; Returns: undefined
                           },
"mark_shopping_item_purchased":
{ Args: { "p_item_id": string,"p_remove"?: boolean }; Returns: string
                           },
"product_rating_summary":
{ Args: { "p_product_id": string }; Returns: {
              "average": number,"histogram": (number)[],"ratings": number,"reviews": number
            }[]
                           },
"product_reviews_page":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_product_id": string }; Returns: {
              "author_name": string,"body": string,"created_at": string,"id": string,"is_mine": boolean,"rating": number,"updated_at": string
            }[]
                           },
"set_library_order":
{ Args: { "p_item_ids": (string)[],"p_status": Database["public"]['Enums']["ownership_status"] }; Returns: undefined
                           },
"top_rated_products":
{ Args: { "p_limit"?: number,"p_min_ratings"?: number }; Returns: {
              "average": number,"brand_name": string,"category": Database["public"]['Enums']["product_category"],"image_url": string,"product_id": string,"product_name": string,"ratings": number
            }[]
                           },
"record_admin_action":
{ Args: { "p_action": string,"p_summary": string,"p_target_id": string,"p_target_type": string }; Returns: undefined
                           },
"save_shelf":
{ Args: { "p_collection_id": string,"p_expected_version": number,"p_library_item_ids": (string)[] }; Returns: number
                           },
"save_shelf_layout":
{ Args: { "p_collection_id": string,"p_expected_version": number,"p_library_item_ids": (string)[],"p_notes": (string)[] }; Returns: number
                           },
"correct_search":
{ Args: { "p_query": string }; Returns: string
                           },
"count_catalog":
{ Args: { "p_category"?: Database["public"]['Enums']["product_category"],"p_query": string }; Returns: number
                           },
"search_catalog":
{ Args: { "p_category"?: Database["public"]['Enums']["product_category"],"p_limit"?: number,"p_offset"?: number,"p_query": string }; Returns: {
              "brand_name": string,"category": Database["public"]['Enums']["product_category"],"default_variant_id": string,"image_url": string,"product_id": string,"product_name": string,"variant_count": number
            }[]
                           },
"search_patterns":
{ Args: { "p_query": string }; Returns: (string)[]
                           },
"set_collection_order":
{ Args: { "p_collection_id": string,"p_expected_version": number,"p_item_ids": (string)[] }; Returns: number
                           },
"shelf_capacity":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"submission_has_pending_photo":
{ Args: { "p_name": string }; Returns: boolean
                           },
"add_to_catalogue":
{ Args: { "p_barcode"?: string,"p_links"?: Json,"p_page_image_urls"?: string[],"p_personal_product_id": string,"p_share_photo"?: boolean,"p_short_name"?: boolean }; Returns: string
                           },
"take_out_of_have":
{ Args: { "p_expected_version": number,"p_library_item_id": string }; Returns: number
                           },
"report_product":
{ Args: { "p_product_id": string,"p_reason": string }; Returns: undefined
                           },
"report_review":
{ Args: { "p_reason": string,"p_review_id": string }; Returns: undefined
                           },
"submit_personal_product":
{ Args: { "p_barcode"?: string,"p_note"?: string,"p_page_image_urls"?: string[],"p_personal_product_id": string,"p_share_photo"?: boolean }; Returns: string
                           }
          }
          Enums: {
            "catalog_status": "active"|"archived","collection_look": "board"|"mini_shelf"|"pouch"|"basket","collection_type": "custom"|"shopping"|"shelf","ownership_status": "owned"|"wishlist"|"finished","product_category": "makeup"|"skincare"|"fragrance"|"haircare"|"body"|"tools"|"other","product_event_type": "added"|"status_changed"|"finished"|"repurchased"|"purchased"|"opened"|"archived"|"restored"|"catalogued"|"listed"|"unlisted","repurchase_intent": "yes"|"no"|"unsure","submission_status": "pending"|"approved"|"rejected","usage_status": "unopened"|"using"|"paused"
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
  "public": {
          Enums: {
            "catalog_status": ["active", "archived"],"collection_look": ["board", "mini_shelf", "pouch", "basket"],"collection_type": ["custom", "shopping", "shelf"],"ownership_status": ["owned", "wishlist", "finished"],"product_category": ["makeup", "skincare", "fragrance", "haircare", "body", "tools", "other"],"product_event_type": ["added", "status_changed", "finished", "repurchased", "purchased", "opened", "archived", "restored", "catalogued", "listed", "unlisted"],"repurchase_intent": ["yes", "no", "unsure"],"submission_status": ["pending", "approved", "rejected"],"usage_status": ["unopened", "using", "paused"]
          }
        }
} as const
