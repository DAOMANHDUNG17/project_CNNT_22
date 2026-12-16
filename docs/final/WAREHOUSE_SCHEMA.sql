-- Schema public extracted from the 2026-11-25 business backup (PostgreSQL 17.11).
-- DDL only. Use an empty QA database with auth.users(id uuid PRIMARY KEY) already provisioned.
-- Owner, ACL, comments and row data are intentionally omitted.
--
-- PostgreSQL database dump
--


-- Dumped from database version 17.11
-- Dumped by pg_dump version 17.11

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: create_inventory_for_product(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_inventory_for_product() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
BEGIN
    INSERT INTO public.inventory(product_id)
    VALUES (NEW.product_id);

    RETURN NEW;
END;
$$;


--
-- Name: set_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: inventory; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inventory (
    product_id character varying(20) NOT NULL,
    quantity_base bigint DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT inventory_quantity_base_check CHECK ((quantity_base >= 0))
);


--
-- Name: product_units; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_units (
    product_unit_id bigint NOT NULL,
    product_id character varying(20) NOT NULL,
    unit_name character varying(30) NOT NULL,
    conversion_factor integer NOT NULL,
    scan_code character varying(80) NOT NULL,
    is_base_unit boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_base_unit_factor CHECK (((NOT is_base_unit) OR (conversion_factor = 1))),
    CONSTRAINT product_units_conversion_factor_check CHECK ((conversion_factor >= 1))
);


--
-- Name: product_units_product_unit_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.product_units ALTER COLUMN product_unit_id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.product_units_product_unit_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.products (
    product_id character varying(20) NOT NULL,
    product_name character varying(150) NOT NULL,
    base_unit character varying(30) NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: scan_points; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.scan_points (
    scan_point_id character varying(20) NOT NULL,
    point_name character varying(100) NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: stock_transactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stock_transactions (
    transaction_id uuid NOT NULL,
    product_id character varying(20) NOT NULL,
    product_unit_id bigint NOT NULL,
    scan_point_id character varying(20) NOT NULL,
    user_id bigint NOT NULL,
    movement_type character varying(3) NOT NULL,
    quantity_packages integer NOT NULL,
    conversion_factor_snapshot integer NOT NULL,
    quantity_base bigint GENERATED ALWAYS AS (((quantity_packages)::bigint * (conversion_factor_snapshot)::bigint)) STORED,
    inventory_after bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    scan_code_snapshot character varying(80) NOT NULL,
    inventory_before bigint NOT NULL,
    CONSTRAINT ck_stock_inventory_math CHECK (((((movement_type)::text = 'IN'::text) AND (inventory_after = (inventory_before + quantity_base))) OR (((movement_type)::text = 'OUT'::text) AND (inventory_after = (inventory_before - quantity_base))))),
    CONSTRAINT stock_transactions_conversion_factor_snapshot_check CHECK ((conversion_factor_snapshot > 0)),
    CONSTRAINT stock_transactions_inventory_after_check CHECK ((inventory_after >= 0)),
    CONSTRAINT stock_transactions_inventory_before_check CHECK ((inventory_before >= 0)),
    CONSTRAINT stock_transactions_movement_type_check CHECK (((movement_type)::text = ANY ((ARRAY['IN'::character varying, 'OUT'::character varying])::text[]))),
    CONSTRAINT stock_transactions_quantity_packages_check CHECK ((quantity_packages > 0))
);


--
-- Name: user_scan_point_access; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_scan_point_access (
    user_id bigint NOT NULL,
    scan_point_id character varying(20) NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    assigned_by bigint,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    user_id bigint NOT NULL,
    username character varying(50) NOT NULL,
    display_name character varying(120) NOT NULL,
    role character varying(20) NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    auth_user_id uuid NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT users_role_check CHECK (((role)::text = ANY ((ARRAY['ADMIN'::character varying, 'STAFF'::character varying, 'VIEWER'::character varying])::text[])))
);


--
-- Name: users_user_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.users ALTER COLUMN user_id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.users_user_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: inventory inventory_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory
    ADD CONSTRAINT inventory_pkey PRIMARY KEY (product_id);


--
-- Name: product_units product_units_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_units
    ADD CONSTRAINT product_units_pkey PRIMARY KEY (product_unit_id);


--
-- Name: product_units product_units_scan_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_units
    ADD CONSTRAINT product_units_scan_code_key UNIQUE (scan_code);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (product_id);


--
-- Name: scan_points scan_points_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scan_points
    ADD CONSTRAINT scan_points_pkey PRIMARY KEY (scan_point_id);


--
-- Name: stock_transactions stock_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_transactions
    ADD CONSTRAINT stock_transactions_pkey PRIMARY KEY (transaction_id);


--
-- Name: product_units uq_product_unit; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_units
    ADD CONSTRAINT uq_product_unit UNIQUE (product_id, unit_name);


--
-- Name: product_units uq_product_unit_product; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_units
    ADD CONSTRAINT uq_product_unit_product UNIQUE (product_unit_id, product_id);


--
-- Name: user_scan_point_access user_scan_point_access_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_scan_point_access
    ADD CONSTRAINT user_scan_point_access_pkey PRIMARY KEY (user_id, scan_point_id);


--
-- Name: users users_auth_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_auth_user_id_key UNIQUE (auth_user_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (user_id);


--
-- Name: users users_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_username_key UNIQUE (username);


--
-- Name: idx_stock_transactions_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_transactions_created_at ON public.stock_transactions USING btree (created_at DESC);


--
-- Name: idx_stock_transactions_product_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_transactions_product_time ON public.stock_transactions USING btree (product_id, created_at DESC);


--
-- Name: idx_stock_transactions_scan_point_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_transactions_scan_point_time ON public.stock_transactions USING btree (scan_point_id, created_at DESC);


--
-- Name: idx_stock_transactions_type_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_transactions_type_time ON public.stock_transactions USING btree (movement_type, created_at DESC);


--
-- Name: idx_stock_transactions_user_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_transactions_user_time ON public.stock_transactions USING btree (user_id, created_at DESC);


--
-- Name: uq_one_base_unit_per_product; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_one_base_unit_per_product ON public.product_units USING btree (product_id) WHERE is_base_unit;


--
-- Name: inventory trg_inventory_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_inventory_updated_at BEFORE UPDATE ON public.inventory FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: products trg_product_inventory; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_product_inventory AFTER INSERT ON public.products FOR EACH ROW EXECUTE FUNCTION public.create_inventory_for_product();


--
-- Name: products trg_products_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: users trg_users_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: stock_transactions fk_stock_product; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_transactions
    ADD CONSTRAINT fk_stock_product FOREIGN KEY (product_id) REFERENCES public.products(product_id) ON DELETE RESTRICT;


--
-- Name: stock_transactions fk_stock_scan_point; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_transactions
    ADD CONSTRAINT fk_stock_scan_point FOREIGN KEY (scan_point_id) REFERENCES public.scan_points(scan_point_id) ON DELETE RESTRICT;


--
-- Name: stock_transactions fk_stock_unit_product; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_transactions
    ADD CONSTRAINT fk_stock_unit_product FOREIGN KEY (product_unit_id, product_id) REFERENCES public.product_units(product_unit_id, product_id) ON DELETE RESTRICT;


--
-- Name: stock_transactions fk_stock_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_transactions
    ADD CONSTRAINT fk_stock_user FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE RESTRICT;


--
-- Name: inventory inventory_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory
    ADD CONSTRAINT inventory_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(product_id);


--
-- Name: product_units product_units_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_units
    ADD CONSTRAINT product_units_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(product_id);


--
-- Name: user_scan_point_access user_scan_point_access_assigned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_scan_point_access
    ADD CONSTRAINT user_scan_point_access_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.users(user_id);


--
-- Name: user_scan_point_access user_scan_point_access_scan_point_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_scan_point_access
    ADD CONSTRAINT user_scan_point_access_scan_point_id_fkey FOREIGN KEY (scan_point_id) REFERENCES public.scan_points(scan_point_id);


--
-- Name: user_scan_point_access user_scan_point_access_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_scan_point_access
    ADD CONSTRAINT user_scan_point_access_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id);


--
-- Name: users users_auth_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id);


--
-- Name: inventory; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;

--
-- Name: product_units; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_units ENABLE ROW LEVEL SECURITY;

--
-- Name: products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

--
-- Name: scan_points; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.scan_points ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_transactions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stock_transactions ENABLE ROW LEVEL SECURITY;

--
-- Name: user_scan_point_access; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_scan_point_access ENABLE ROW LEVEL SECURITY;

--
-- Name: users; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--
